// @ts-expect-error - bun:test types are provided by Bun runtime
import { describe, expect, it } from 'bun:test';
import {
	buildDiscordEmbed,
	buildDiscordThreadName,
	sendCommissionToDiscord
} from '../src/lib/server/discord';
import type { CommissionSubmissionPayload } from '../src/lib/types/commission';

const samplePayload: CommissionSubmissionPayload = {
	commissionPackage: 'partial',
	estimatedBasePrice: 3550000,
	formattedPrice: '~ Rp 3.550.000',
	activeParts: ['head', 'paws', 'tail', 'arm_sleeves'],
	head: {
		headCircumference: 56,
		headHeight: 25,
		headAddons: 'Magnetic tongue'
	},
	paws: {
		fingerCount: '4-Finger'
	},
	tail: {
		tailSize: 'Standard'
	},
	armSleeves: {
		armLength: 55,
		upperArmCircumference: 30,
		wristWidth: 17
	},
	general: {
		characterNameSpecies: 'Meowcha (Calico Cat)',
		refSheetType: 'url',
		refSheetUrl: 'https://example.com/refsheet.png',
		refSheetFileName: '',
		furType: 'Local faux fur',
		furColorCount: '3–4',
		artisticLiberty: 'Follow ref strictly',
		contactName: 'MeowchaClient',
		contactMethod: 'Discord',
		contactValue: 'meowcha#0001',
		shippingDestination: 'Indonesia',
		agreeToTerms: true
	},
	submittedAt: '2026-12-07T05:00:00.000Z'
};

describe('Discord webhook payload builders', () => {
	it('builds a thread name capped at 100 characters', () => {
		const name = buildDiscordThreadName(samplePayload);
		expect(name).toBe('[Partial] Meowcha (Calico Cat) — MeowchaClient (~ Rp 3.550.000)');
		expect(name.length).toBeLessThanOrEqual(100);

		const longPayload: CommissionSubmissionPayload = {
			...samplePayload,
			general: {
				...samplePayload.general,
				characterNameSpecies: 'A'.repeat(120)
			}
		};
		const longName = buildDiscordThreadName(longPayload);
		expect(longName.length).toBe(100);
		expect(longName.endsWith('…')).toBe(true);
	});

	it('includes only active part specifications in embed fields', () => {
		const embed = buildDiscordEmbed(samplePayload);
		const fieldNames = embed.fields.map((f) => f.name);
		expect(fieldNames).toContain('Head Specifications');
		expect(fieldNames).toContain('Paws Specifications');
		expect(fieldNames).toContain('Tail Specifications');
		expect(fieldNames).toContain('Arm Sleeves Specifications');
		expect(embed.image?.url).toBe('https://example.com/refsheet.png');

		const headOnlyPayload: CommissionSubmissionPayload = {
			...samplePayload,
			commissionPackage: 'per_parts',
			activeParts: ['head'],
			paws: undefined,
			tail: undefined,
			armSleeves: undefined
		};
		const headOnlyEmbed = buildDiscordEmbed(headOnlyPayload);
		const headOnlyFieldNames = headOnlyEmbed.fields.map((f) => f.name);
		expect(headOnlyFieldNames).toContain('Head Specifications');
		expect(headOnlyFieldNames).not.toContain('Paws Specifications');
		expect(headOnlyFieldNames).not.toContain('Tail Specifications');
		expect(headOnlyFieldNames).not.toContain('Arm Sleeves Specifications');
	});

	it('posts JSON with thread_name and wait=true for URL refsheets', async () => {
		const originalFetch = globalThis.fetch;
		let capturedUrl = '';
		let capturedInit: RequestInit | undefined;

		globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
			capturedUrl = String(input);
			capturedInit = init;
			return new Response(JSON.stringify({ id: 'msg-1', channel_id: 'thread-1' }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			});
		}) as typeof fetch;

		try {
			const res = await sendCommissionToDiscord(
				'https://discord.com/api/webhooks/123/abc',
				samplePayload,
				{ appliedTags: ['999'] }
			);

			expect(res).toEqual({ messageId: 'msg-1', threadId: 'thread-1' });
			expect(capturedUrl).toBe('https://discord.com/api/webhooks/123/abc?wait=true');
			expect(capturedInit?.method).toBe('POST');

			const body = JSON.parse(String(capturedInit?.body));
			expect(body.thread_name).toBe(
				'[Partial] Meowcha (Calico Cat) — MeowchaClient (~ Rp 3.550.000)'
			);
			expect(body.applied_tags).toEqual(['999']);
			expect(body.allowed_mentions).toEqual({ parse: [] });
			expect(body.embeds).toHaveLength(1);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	it('posts multipart FormData with file attachment for uploaded data URL refsheets', async () => {
		const originalFetch = globalThis.fetch;
		let capturedInit: RequestInit | undefined;

		globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
			capturedInit = init;
			return new Response(JSON.stringify({ id: 'msg-2', channel_id: 'thread-2' }), {
				status: 200,
				headers: { 'Content-Type': 'application/json' }
			});
		}) as typeof fetch;

		try {
			const uploadPayload: CommissionSubmissionPayload = {
				...samplePayload,
				general: {
					...samplePayload.general,
					refSheetType: 'upload',
					refSheetFileName: 'my ref.png',
					refSheetUrl: 'data:image/png;base64,iVBORw0KGgo='
				}
			};

			const res = await sendCommissionToDiscord(
				'https://discord.com/api/webhooks/123/abc',
				uploadPayload
			);

			expect(res).toEqual({ messageId: 'msg-2', threadId: 'thread-2' });
			expect(capturedInit?.body).toBeInstanceOf(FormData);
			const fd = capturedInit?.body as FormData;
			const payloadJson = JSON.parse(String(fd.get('payload_json')));
			expect(payloadJson.embeds[0].image.url).toBe('attachment://my_ref.png');
			expect(fd.get('files[0]')).toBeInstanceOf(Blob);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});
});
