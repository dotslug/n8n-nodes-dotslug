import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class DotslugApi implements ICredentialType {
	name = 'dotslugApi';

	displayName = 'Dotslug API';

	documentationUrl = 'https://dotslug.com/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			placeholder: 'dsl_live_...',
			description:
				'Your Dotslug API key (starts with dsl_live_). Create a free key with 100 signup units at https://dotslug.com/account.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// Single cached .com lookup with handle checks disabled (at most 1 unit).
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://dotslug.com',
			url: '/api/v1/check',
			method: 'GET',
			qs: {
				name: 'dotslug',
				tlds: 'com',
				handles: 'none',
			},
		},
	};
}
