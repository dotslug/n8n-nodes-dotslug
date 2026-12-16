import {
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestOptions,
	type INodeExecutionData,
	type INodeProperties,
	type INodeType,
	type INodeTypeDescription,
} from 'n8n-workflow';

const BASE_URL = 'https://dotslug.com';
const MAX_BATCH = 50;

const SINGLE_OPS = ['checkName', 'checkDomains', 'checkHandles'];
const DOMAIN_OPS = ['checkName', 'checkDomains', 'checkBatch'];
const HANDLE_OPS = ['checkName', 'checkHandles', 'checkBatch'];

interface FullResponse {
	body: IDataObject | string | undefined;
	headers: Record<string, string | string[] | undefined>;
	statusCode: number;
}

function parseList(raw: string): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const entry of raw.split(/[\n,]+/u)) {
		const cleaned = entry.trim().toLowerCase().replace(/^\./u, '');
		if (cleaned && !seen.has(cleaned)) {
			seen.add(cleaned);
			out.push(cleaned);
		}
	}
	return out;
}

function header(headers: FullResponse['headers'], name: string): string | null {
	const value = headers[name];
	const first = Array.isArray(value) ? value[0] : value;
	return first === undefined ? null : first;
}

function numericHeader(headers: FullResponse['headers'], name: string): number | null {
	const value = header(headers, name);
	return value === null ? null : Number(value);
}

const tldPresetProperty: INodeProperties = {
	displayName: 'TLD Preset',
	name: 'tldPreset',
	type: 'options',
	default: 'core',
	displayOptions: { show: { operation: DOMAIN_OPS } },
	options: [
		{ name: 'Core (10 TLDs, 1 Unit/Name)', value: 'core' },
		{ name: 'Brand', value: 'brand' },
		{ name: 'Tech', value: 'tech' },
		{ name: 'Creator', value: 'creator' },
		{ name: 'All 30 Curated TLDs (2 Units/Name, API Key)', value: 'all' },
		{ name: 'Custom List', value: 'custom' },
	],
	description: 'Curated TLD preset, or Custom List to pass explicit TLDs (any valid ICANN TLD)',
};

const handlePresetProperty: INodeProperties = {
	displayName: 'Handle Preset',
	name: 'handlePreset',
	type: 'options',
	default: 'default',
	displayOptions: { show: { operation: HANDLE_OPS } },
	options: [
		{ name: 'Default (GitHub, X, Npm, PyPI)', value: 'default' },
		{ name: 'Core', value: 'core' },
		{ name: 'Developer', value: 'dev' },
		{ name: 'Creator', value: 'creator' },
		{ name: 'Social', value: 'social' },
		{ name: 'All Standard Platforms (26, or 30 w/ Deep Social)', value: 'all' },
		{ name: 'Custom List', value: 'custom' },
		{ name: 'None (Skip Handles)', value: 'none' },
	],
	description: 'Curated handle/username preset, or Custom List to pick platforms',
};

export class Dotslug implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Dotslug',
		name: 'dotslug',
		icon: 'file:dotslug.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Check domain availability across 30 TLDs with neutral registrar pricing and 30 developer/social handles via the Dotslug API',
		defaults: {
			name: 'Dotslug',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'dotslugApi',
				required: false,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Check Name',
						value: 'checkName',
						description: 'Check domains and handles for one candidate name',
						action: 'Check domains and handles for a name',
					},
					{
						name: 'Check Domains',
						value: 'checkDomains',
						description:
							'Check domain availability with annual renewal, first-year, and 3-year registrar quotes',
						action: 'Check domain availability and registrar pricing',
					},
					{
						name: 'Check Handles',
						value: 'checkHandles',
						description: 'Check developer, creator, and social handle availability',
						action: 'Check handle availability',
					},
					{
						name: 'Check Batch',
						value: 'checkBatch',
						description: 'Screen up to 50 candidate names in one parallel request',
						action: 'Check a batch of candidate names',
					},
				],
				default: 'checkName',
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'launchgrid',
				displayOptions: { show: { operation: SINGLE_OPS } },
				description:
					'Candidate project name, brand slug, or explicit domain with any ICANN TLD (e.g. launchgrid.store)',
			},
			{
				displayName: 'Names',
				name: 'names',
				type: 'string',
				typeOptions: { rows: 5 },
				required: true,
				default: '',
				placeholder: 'launchgrid\nbuildpulse\nshipframe',
				displayOptions: { show: { operation: ['checkBatch'] } },
				description:
					'Comma- or newline-separated candidate names (anonymous ≤3, free key ≤5, prepaid packs ≤50 per request)',
			},
			tldPresetProperty,
			{
				displayName: 'TLDs',
				name: 'tlds',
				type: 'string',
				default: 'com,ai,dev,io',
				displayOptions: { show: { operation: DOMAIN_OPS, tldPreset: ['custom'] } },
				description:
					'Comma-separated TLDs without leading dots (max 30). More than 10 TLDs meters at 2 units/name and needs an API key.',
			},
			handlePresetProperty,
			{
				displayName: 'Platforms',
				name: 'handles',
				type: 'string',
				default: 'github,x,npm,pypi',
				displayOptions: { show: { operation: HANDLE_OPS, handlePreset: ['custom'] } },
				description:
					'Comma-separated platforms, e.g. github,x,npm,pypi,youtube,bluesky,telegram,discord,huggingface,dockerhub,crates,tiktok,instagram,linkedin',
			},
			{
				displayName: 'Split Results',
				name: 'splitResults',
				type: 'boolean',
				default: true,
				displayOptions: { show: { operation: ['checkBatch'] } },
				description:
					'Whether to emit one n8n item per checked name instead of a single batch response object',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Deep Social',
						name: 'deepSocial',
						type: 'boolean',
						default: false,
						description:
							'Whether to include Instagram, LinkedIn, Reddit, and Product Hunt checks (3 units/name, prepaid credits required, max 10 names per batch)',
					},
					{
						displayName: 'Force Refresh',
						name: 'forceRefresh',
						type: 'boolean',
						default: false,
						description:
							'Whether to bypass the cache and run live checks (2 units/name, API key required)',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		let hasCredentials = false;
		try {
			await this.getCredentials('dotslugApi');
			hasCredentials = true;
		} catch {
			hasCredentials = false;
		}

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const body: IDataObject = {};

				if (operation === 'checkBatch') {
					const names = parseList(this.getNodeParameter('names', i) as string);
					if (names.length === 0) {
						throw new NodeOperationError(this.getNode(), 'Provide at least 1 candidate name', {
							itemIndex: i,
						});
					}
					if (names.length > MAX_BATCH) {
						throw new NodeOperationError(
							this.getNode(),
							`Check Batch accepts at most ${MAX_BATCH} names per request (received ${names.length})`,
							{ itemIndex: i },
						);
					}
					body.names = names;
				} else {
					const name = (this.getNodeParameter('name', i) as string).trim();
					if (!name) {
						throw new NodeOperationError(this.getNode(), 'Name must not be empty', {
							itemIndex: i,
						});
					}
					body.name = name;
				}

				if (DOMAIN_OPS.includes(operation)) {
					const tldPreset = this.getNodeParameter('tldPreset', i) as string;
					if (tldPreset === 'custom') {
						const tlds = parseList(this.getNodeParameter('tlds', i) as string);
						if (tlds.length === 0) {
							throw new NodeOperationError(this.getNode(), 'Provide at least 1 TLD', {
								itemIndex: i,
							});
						}
						body.tlds = tlds;
					} else {
						body.tldPreset = tldPreset;
					}
				} else {
					body.includeDomains = false;
				}

				if (HANDLE_OPS.includes(operation)) {
					const handlePreset = this.getNodeParameter('handlePreset', i) as string;
					if (handlePreset === 'custom') {
						body.handles = parseList(this.getNodeParameter('handles', i) as string);
					} else if (handlePreset === 'none') {
						body.handles = [];
					} else if (handlePreset !== 'default') {
						body.handlePreset = handlePreset;
					}
				} else {
					body.includeHandles = false;
				}

				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				if (options.deepSocial === true) body.deepSocial = true;
				if (options.forceRefresh === true) body.forceRefresh = true;

				const request: IHttpRequestOptions = {
					method: 'POST',
					baseURL: BASE_URL,
					url: '/api/v1/check',
					body,
					json: true,
					returnFullResponse: true,
					ignoreHttpStatusErrors: true,
				};

				const response = (
					hasCredentials
						? await this.helpers.httpRequestWithAuthentication.call(this, 'dotslugApi', request)
						: await this.helpers.httpRequest(request)
				) as FullResponse;

				const payload = (typeof response.body === 'object' && response.body !== null
					? response.body
					: {}) as IDataObject;

				if (response.statusCode >= 400) {
					const error = (payload.error ?? {}) as IDataObject;
					const parts = [
						error.agentHint,
						error.upgradeUrl ? `Upgrade: ${error.upgradeUrl}` : undefined,
						error.accountUrl ? `Account: ${error.accountUrl}` : undefined,
					].filter(Boolean);
					throw new NodeOperationError(
						this.getNode(),
						`Dotslug API ${response.statusCode} ${String(error.code ?? 'error')}: ${String(
							error.message ?? 'Request failed',
						)}`,
						{ itemIndex: i, description: parts.join(' · ') || undefined },
					);
				}

				const usage: IDataObject = {
					plan: header(response.headers, 'x-dotslug-plan'),
					remaining: numericHeader(response.headers, 'x-dotslug-remaining'),
					unitsCharged: numericHeader(response.headers, 'x-dotslug-units-charged'),
				};

				const splitResults =
					operation === 'checkBatch' && (this.getNodeParameter('splitResults', i, true) as boolean);

				if (splitResults && Array.isArray(payload.results)) {
					for (const entry of payload.results as IDataObject[]) {
						returnData.push({ json: { ...entry, usage }, pairedItem: { item: i } });
					}
				} else {
					returnData.push({ json: { ...payload, usage }, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: error instanceof Error ? error.message : String(error) },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
