import type { CommissionPackage, CommissionSubmissionPayload } from '$lib/types/commission';
import { PRICE_ESTIMATE_NOTICE } from '$lib/utils/commission';

const PACKAGE_LABELS: Record<CommissionPackage, string> = {
	partial: 'Partial',
	mini_partial: 'Mini Partial',
	per_parts: 'Per Parts'
};

const PART_LABELS: Record<string, string> = {
	head: 'Head',
	paws: 'Paws',
	tail: 'Tail',
	arm_sleeves: 'Arm Sleeves'
};

interface DiscordEmbedField {
	name: string;
	value: string;
	inline?: boolean;
}

interface DiscordWebhookResponse {
	id?: string;
	channel_id?: string;
}

export interface DiscordSubmissionOptions {
	appliedTags?: string[];
}

export interface DiscordSubmissionResult {
	messageId?: string;
	threadId?: string;
}

function truncate(text: string, maxLength: number): string {
	const cleaned = text.trim();
	if (cleaned.length <= maxLength) return cleaned;
	return `${cleaned.slice(0, Math.max(0, maxLength - 1))}…`;
}

function sanitizeFileName(name: string): string {
	const trimmed = name.trim() || 'refsheet.png';
	return trimmed.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function parseDataUrl(dataUrl: string): { mimeType: string; bytes: Uint8Array } | null {
	const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
	if (!match) return null;

	const mimeType = match[1];
	const base64 = match[2];
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return { mimeType, bytes };
}

function isLikelyImageUrl(url: string): boolean {
	try {
		const parsed = new URL(url);
		return /\.(png|jpe?g|webp|gif|avif)$/i.test(parsed.pathname);
	} catch {
		return false;
	}
}

function buildWebhookUrlWithWait(rawUrl: string): string {
	const url = new URL(rawUrl.trim());
	url.searchParams.set('wait', 'true');
	return url.toString();
}

export function buildDiscordThreadName(payload: CommissionSubmissionPayload): string {
	const pkgLabel = PACKAGE_LABELS[payload.commissionPackage] ?? payload.commissionPackage;
	const character = payload.general.characterNameSpecies.trim() || 'Unnamed Character';
	const client = payload.general.contactName.trim() || 'Unknown Client';
	const price = `${payload.formattedPrice}${payload.general.furColorCount === '5+' ? '+' : ''}`;
	return truncate(`[${pkgLabel}] ${character} — ${client} (${price})`, 100);
}

export function buildDiscordEmbed(
	payload: CommissionSubmissionPayload,
	attachmentFileName?: string
) {
	const pkgLabel = PACKAGE_LABELS[payload.commissionPackage] ?? payload.commissionPackage;
	const priceDisplay = `${payload.formattedPrice}${payload.general.furColorCount === '5+' ? '+' : ''}`;
	const activePartsDisplay =
		payload.activeParts.map((part) => PART_LABELS[part] ?? part).join(', ') || 'None';

	const fields: DiscordEmbedField[] = [
		{
			name: 'Package',
			value: pkgLabel,
			inline: true
		},
		{
			name: 'Estimated Base Price',
			value: `**${priceDisplay}**`,
			inline: true
		},
		{
			name: 'Active Parts',
			value: activePartsDisplay,
			inline: true
		},
		{
			name: 'Character & Species',
			value: truncate(payload.general.characterNameSpecies || '-', 1024),
			inline: true
		},
		{
			name: 'Fur Type & Colors',
			value: `${payload.general.furType || '-'} • ${payload.general.furColorCount || '-'} colors`,
			inline: true
		},
		{
			name: 'Artistic Liberty',
			value: truncate(payload.general.artisticLiberty || '-', 1024),
			inline: true
		}
	];

	if (payload.head) {
		const headLines = [
			`• Circumference: **${payload.head.headCircumference} cm**`,
			`• Height: **${payload.head.headHeight} cm**`
		];
		if (payload.head.headAddons?.trim()) {
			headLines.push(`• Add-ons: ${payload.head.headAddons.trim()}`);
		}
		fields.push({
			name: 'Head Specifications',
			value: truncate(headLines.join('\n'), 1024),
			inline: false
		});
	}

	if (payload.paws) {
		fields.push({
			name: 'Paws Specifications',
			value: `• Finger Count: **${payload.paws.fingerCount}**`,
			inline: true
		});
	}

	if (payload.tail) {
		fields.push({
			name: 'Tail Specifications',
			value: `• Tail Size: **${payload.tail.tailSize}**`,
			inline: true
		});
	}

	if (payload.armSleeves) {
		const sleeveLines = [
			`• Arm Length: **${payload.armSleeves.armLength} cm**`,
			`• Upper Arm Circumference: **${payload.armSleeves.upperArmCircumference} cm**`,
			`• Wrist Width: **${payload.armSleeves.wristWidth} cm**`
		];
		fields.push({
			name: 'Arm Sleeves Specifications',
			value: truncate(sleeveLines.join('\n'), 1024),
			inline: false
		});
	}

	if (payload.general.refSheetType === 'upload') {
		fields.push({
			name: 'Reference Sheet',
			value: attachmentFileName
				? `Uploaded image attached (\`${attachmentFileName}\`)`
				: truncate(payload.general.refSheetFileName || 'Uploaded image', 1024),
			inline: false
		});
	} else {
		fields.push({
			name: 'Reference Sheet URL',
			value: truncate(payload.general.refSheetUrl || '-', 1024),
			inline: false
		});
	}

	fields.push(
		{
			name: 'Client Name / Handle',
			value: truncate(payload.general.contactName || '-', 1024),
			inline: true
		},
		{
			name: `Primary Contact (${payload.general.contactMethod})`,
			value: truncate(payload.general.contactValue || '-', 1024),
			inline: true
		},
		{
			name: 'Shipping Destination',
			value: truncate(payload.general.shippingDestination || '-', 1024),
			inline: true
		},
		{
			name: '18+ & TOS Agreement',
			value: payload.general.agreeToTerms ? 'Confirmed (18+ & agreed)' : 'Not confirmed',
			inline: true
		}
	);

	const embed: {
		title: string;
		color: number;
		fields: DiscordEmbedField[];
		footer: { text: string };
		timestamp: string;
		image?: { url: string };
	} = {
		title: 'New Fursuit Commission Quote Request',
		color: 0x84cc16,
		fields,
		footer: {
			text: PRICE_ESTIMATE_NOTICE
		},
		timestamp: payload.submittedAt
	};

	if (attachmentFileName) {
		embed.image = { url: `attachment://${attachmentFileName}` };
	} else if (
		payload.general.refSheetType === 'url' &&
		isLikelyImageUrl(payload.general.refSheetUrl)
	) {
		embed.image = { url: payload.general.refSheetUrl.trim() };
	}

	return embed;
}

export async function sendCommissionToDiscord(
	webhookUrl: string,
	payload: CommissionSubmissionPayload,
	options: DiscordSubmissionOptions = {}
): Promise<DiscordSubmissionResult> {
	const endpoint = buildWebhookUrlWithWait(webhookUrl);
	const threadName = buildDiscordThreadName(payload);

	let parsedUpload: { mimeType: string; bytes: Uint8Array } | null = null;
	let attachmentFileName: string | undefined;

	if (
		payload.general.refSheetType === 'upload' &&
		payload.general.refSheetUrl.startsWith('data:')
	) {
		parsedUpload = parseDataUrl(payload.general.refSheetUrl);
		if (parsedUpload) {
			attachmentFileName = sanitizeFileName(payload.general.refSheetFileName || 'refsheet.png');
		}
	}

	const embed = buildDiscordEmbed(payload, attachmentFileName);

	const discordBody: Record<string, unknown> = {
		thread_name: threadName,
		embeds: [embed],
		allowed_mentions: { parse: [] }
	};

	if (options.appliedTags && options.appliedTags.length > 0) {
		discordBody.applied_tags = options.appliedTags.slice(0, 5);
	}

	let response: Response;

	if (parsedUpload && attachmentFileName) {
		const formData = new FormData();
		formData.append('payload_json', JSON.stringify(discordBody));
		const blobBytes = new Uint8Array(parsedUpload.bytes);
		const blob = new Blob([blobBytes], { type: parsedUpload.mimeType });
		formData.append('files[0]', blob, attachmentFileName);

		response = await fetch(endpoint, {
			method: 'POST',
			body: formData
		});
	} else {
		response = await fetch(endpoint, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify(discordBody)
		});
	}

	if (!response.ok) {
		const errorBody = await response.text();
		let parsedErrorCode: number | undefined;
		try {
			const json = JSON.parse(errorBody) as { code?: number; message?: string };
			parsedErrorCode = json.code;
		} catch {
			// Ignore JSON parse error
		}

		if (parsedErrorCode === 220003) {
			throw new Error(
				'Discord webhook must point to a Forum or Media channel to automatically create a new thread (error 220003).'
			);
		}

		throw new Error(`Discord webhook request failed (${response.status}): ${errorBody}`);
	}

	const data = (await response.json().catch(() => ({}))) as DiscordWebhookResponse;
	return {
		messageId: data.id,
		threadId: data.channel_id
	};
}
