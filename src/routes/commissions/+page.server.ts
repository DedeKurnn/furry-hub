import { fail } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { Actions, PageServerLoad } from './$types';
import type { CommissionFormState } from '$lib/types/commission';
import { sendCommissionToDiscord } from '$lib/server/discord';
import {
	buildSubmissionPayload,
	INITIAL_FORM_STATE,
	validateCommissionForm
} from '$lib/utils/commission';

function isHideImportedFurEnabled(platform?: App.Platform): boolean {
	const raw = env.HIDE_IMPORTED_FUR ?? platform?.env?.HIDE_IMPORTED_FUR ?? '';
	return ['true', '1', 'yes'].includes(raw.trim().toLowerCase());
}

export const load: PageServerLoad = async ({ platform }) => {
	return {
		initialState: INITIAL_FORM_STATE,
		hideImportedFur: isHideImportedFurEnabled(platform)
	};
};

export const actions: Actions = {
	submitQuote: async ({ request, platform }) => {
		const formData = await request.formData();
		const rawStateJson = formData.get('statePayload');

		if (!rawStateJson || typeof rawStateJson !== 'string') {
			return fail(400, {
				success: false,
				error: 'Invalid submission payload.'
			});
		}

		let parsedState: CommissionFormState;
		try {
			parsedState = JSON.parse(rawStateJson) as CommissionFormState;
		} catch (err) {
			console.error('Commission quote submission parse error:', err);
			return fail(400, {
				success: false,
				error: 'Could not process form submission.'
			});
		}

		const hideImportedFur = isHideImportedFurEnabled(platform);
		const validation = validateCommissionForm(parsedState, { hideImportedFur });

		if (!validation.isValid) {
			return fail(400, {
				success: false,
				errors: validation.errors
			});
		}

		const webhookUrl = env.DISCORD_WEBHOOK_URL ?? platform?.env?.DISCORD_WEBHOOK_URL;
		if (!webhookUrl?.trim()) {
			console.error('Missing DISCORD_WEBHOOK_URL environment variable.');
			return fail(500, {
				success: false,
				error: 'Commission submission is not configured yet. Please contact the studio directly.'
			});
		}

		const rawTagIds = env.DISCORD_THREAD_TAG_IDS ?? platform?.env?.DISCORD_THREAD_TAG_IDS;
		const appliedTags = rawTagIds
			? rawTagIds
					.split(',')
					.map((id) => id.trim())
					.filter(Boolean)
			: undefined;

		const payload = buildSubmissionPayload(parsedState, { hideImportedFur });

		try {
			const discordResult = await sendCommissionToDiscord(webhookUrl, payload, {
				appliedTags
			});

			return {
				success: true,
				threadId: discordResult.threadId,
				messageId: discordResult.messageId
			};
		} catch (err) {
			console.error('Discord webhook submission error:', err);
			return fail(502, {
				success: false,
				error: 'Failed to submit your quote to Discord. Please try again in a moment.'
			});
		}
	}
};
