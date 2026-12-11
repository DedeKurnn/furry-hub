import type {
	CommissionFormState,
	CommissionPackage,
	CommissionSubmissionPayload,
	GeneralData,
	HeadData,
	PawsData,
	PriceBreakdown,
	TailData,
	ArmSleevesData,
	PartType,
	FurType,
	FurColorCount
} from '$lib/types/commission';

export const BASE_PRICES = {
	local: {
		partial: 3200000,
		mini_partial: 2800000,
		per_parts: {
			head: 2000000,
			paws: 500000,
			tail: 500000,
			arm_sleeves: 400000
		}
	},
	imported: {
		partial: 4900000,
		mini_partial: 4600000
	}
} as const;

export const COLOR_COUNT_ADJUSTMENTS = {
	local: {
		'1–2': 0,
		'3–4': 150000,
		'5+': 300000
	},
	imported: {
		'1–2': 0,
		'3–4': 1200000,
		'5+': 1800000
	}
} as const;

export const TAIL_BASE_PRICE = 600000;
export const TAIL_ADJUSTMENT_PERCENT = 0.2; // 20%
export const TAIL_ADJUSTMENT_AMOUNT = TAIL_BASE_PRICE * TAIL_ADJUSTMENT_PERCENT; // 120,000

export const PRICE_ESTIMATE_NOTICE =
	'Estimate only. The actual price will be determined after your selections and reference sheet are reviewed.';

export const TAIL_SIZE_NOTE =
	'Tail size adjusts the estimated price (Nub −20%, Floor-Dragger +20% on the tail price).';

export function formatIDR(amount: number): string {
	const formatted = new Intl.NumberFormat('id-ID', {
		maximumFractionDigits: 0
	}).format(Math.round(amount));
	return `Rp ${formatted}`;
}

/**
 * Formats a final estimated price with a leading tilde (~ Rp 3.400.000)
 */
export function formatEstimatedIDR(amount: number): string {
	return `~ ${formatIDR(amount)}`;
}

export const INITIAL_HEAD_DATA: HeadData = {
	headAddons: '',
	headCircumference: '',
	headHeight: ''
};

export const INITIAL_PAWS_DATA: PawsData = {
	fingerCount: ''
};

export const INITIAL_TAIL_DATA: TailData = {
	tailSize: 'Standard'
};

export const INITIAL_ARM_SLEEVES_DATA: ArmSleevesData = {
	armLength: '',
	upperArmCircumference: '',
	wristWidth: ''
};

export const INITIAL_GENERAL_DATA: GeneralData = {
	characterNameSpecies: '',
	refSheetType: 'url',
	refSheetUrl: '',
	refSheetFileName: '',
	furType: 'Local faux fur',
	furColorCount: '',
	artisticLiberty: '',
	contactName: '',
	contactMethod: 'Discord',
	contactValue: '',
	shippingDestination: '',
	agreeToTerms: false
};

export const INITIAL_FORM_STATE: CommissionFormState = {
	commissionPackage: 'partial',
	selectedParts: ['head', 'paws', 'tail', 'arm_sleeves'],
	head: { ...INITIAL_HEAD_DATA },
	paws: { ...INITIAL_PAWS_DATA },
	tail: { ...INITIAL_TAIL_DATA },
	armSleeves: { ...INITIAL_ARM_SLEEVES_DATA },
	general: { ...INITIAL_GENERAL_DATA }
};

export function getActiveParts(pkg: CommissionPackage, selectedParts: PartType[]): PartType[] {
	if (pkg === 'partial') {
		return ['head', 'paws', 'tail', 'arm_sleeves'];
	}
	if (pkg === 'mini_partial') {
		return ['head', 'paws', 'tail'];
	}
	// per_parts
	return selectedParts;
}

export function detectBundleFromParts(parts: PartType[]): 'partial' | 'mini_partial' | null {
	const hasHead = parts.includes('head');
	const hasPaws = parts.includes('paws');
	const hasTail = parts.includes('tail');
	const hasArmSleeves = parts.includes('arm_sleeves');

	if (hasHead && hasPaws && hasTail && hasArmSleeves) {
		return 'partial';
	}
	if (hasHead && hasPaws && hasTail && !hasArmSleeves && parts.length === 3) {
		return 'mini_partial';
	}
	return null;
}

export function isPartVisible(
	part: PartType,
	pkg: CommissionPackage,
	selectedParts: PartType[]
): boolean {
	const active = getActiveParts(pkg, selectedParts);
	return active.includes(part);
}

export function getTailAdjustment(tailSize: string, isTailActive: boolean): number {
	if (!isTailActive) return 0;
	if (tailSize === 'Nub / Small') {
		return -TAIL_ADJUSTMENT_AMOUNT; // -120,000
	}
	if (tailSize === 'Floor-Dragger') {
		return TAIL_ADJUSTMENT_AMOUNT; // +120,000
	}
	return 0; // Standard or not set
}

export function getColorCountAdjustment(
	furType: FurType | '',
	furColorCount: FurColorCount | '',
	pkg: CommissionPackage
): number {
	const isImported = pkg !== 'per_parts' && furType === 'Imported furs';
	const table = isImported ? COLOR_COUNT_ADJUSTMENTS.imported : COLOR_COUNT_ADJUSTMENTS.local;

	if (furColorCount === '3–4') {
		return table['3–4'];
	}
	if (furColorCount === '5+') {
		return table['5+'];
	}
	return 0; // '1–2' or not set
}

export function calculatePriceBreakdown(
	pkg: CommissionPackage,
	selectedParts: PartType[],
	tailSize: string,
	furType: FurType | '' = 'Local faux fur',
	furColorCount: FurColorCount | '' = '1–2'
): PriceBreakdown {
	const effectiveFurType: FurType =
		pkg !== 'per_parts' && furType === 'Imported furs' ? 'Imported furs' : 'Local faux fur';
	const activeParts = getActiveParts(pkg, selectedParts);
	const hasTail = activeParts.includes('tail');
	const tailAdj = getTailAdjustment(tailSize, hasTail);
	const colorAdj = getColorCountAdjustment(effectiveFurType, furColorCount, pkg);
	const colorCountLabel = furColorCount || '1–2';
	const isUpwards = furColorCount === '5+';

	if (pkg === 'partial') {
		const base =
			effectiveFurType === 'Imported furs'
				? BASE_PRICES.imported.partial
				: BASE_PRICES.local.partial;
		const total = Math.max(0, base + tailAdj + colorAdj);
		return {
			packageType: pkg,
			baseName: `Partial Bundle (${effectiveFurType})`,
			basePrice: base,
			furType: effectiveFurType,
			partsBreakdown: [{ name: `Partial Bundle Base (${effectiveFurType})`, price: base }],
			tailAdjustment: tailAdj,
			colorAdjustment: colorAdj,
			colorCountLabel,
			isUpwards,
			totalEstimatedBasePrice: total,
			formattedTotal: formatEstimatedIDR(total)
		};
	}

	if (pkg === 'mini_partial') {
		const base =
			effectiveFurType === 'Imported furs'
				? BASE_PRICES.imported.mini_partial
				: BASE_PRICES.local.mini_partial;
		const total = Math.max(0, base + tailAdj + colorAdj);
		return {
			packageType: pkg,
			baseName: `Mini Partial Bundle (${effectiveFurType})`,
			basePrice: base,
			furType: effectiveFurType,
			partsBreakdown: [{ name: `Mini Partial Bundle Base (${effectiveFurType})`, price: base }],
			tailAdjustment: tailAdj,
			colorAdjustment: colorAdj,
			colorCountLabel,
			isUpwards,
			totalEstimatedBasePrice: total,
			formattedTotal: formatEstimatedIDR(total)
		};
	}

	// Per Parts (Local faux fur only)
	const breakdown: { name: string; price: number }[] = [];
	let subtotal = 0;

	if (activeParts.includes('head')) {
		breakdown.push({ name: 'Head', price: BASE_PRICES.local.per_parts.head });
		subtotal += BASE_PRICES.local.per_parts.head;
	}
	if (activeParts.includes('paws')) {
		breakdown.push({ name: 'Paws', price: BASE_PRICES.local.per_parts.paws });
		subtotal += BASE_PRICES.local.per_parts.paws;
	}
	if (activeParts.includes('tail')) {
		breakdown.push({ name: 'Tail Base', price: BASE_PRICES.local.per_parts.tail });
		subtotal += BASE_PRICES.local.per_parts.tail;
	}
	if (activeParts.includes('arm_sleeves')) {
		breakdown.push({ name: 'Arm Sleeves', price: BASE_PRICES.local.per_parts.arm_sleeves });
		subtotal += BASE_PRICES.local.per_parts.arm_sleeves;
	}

	const effectiveColorAdj = activeParts.length > 0 ? colorAdj : 0;
	const total = Math.max(0, subtotal + tailAdj + effectiveColorAdj);

	return {
		packageType: pkg,
		baseName: 'Per Parts Selection (Local faux fur)',
		basePrice: subtotal,
		furType: 'Local faux fur',
		partsBreakdown: breakdown,
		tailAdjustment: tailAdj,
		colorAdjustment: effectiveColorAdj,
		colorCountLabel,
		isUpwards: activeParts.length > 0 && isUpwards,
		totalEstimatedBasePrice: total,
		formattedTotal: formatEstimatedIDR(total)
	};
}

export interface CommissionFormOptions {
	hideImportedFur?: boolean;
}

export function sanitizeFormState(
	state: CommissionFormState,
	options: CommissionFormOptions = {}
): CommissionFormState {
	let pkg = state.commissionPackage;
	let parts = [...state.selectedParts];

	// Auto-convert bundle combinations if on per_parts
	if (pkg === 'per_parts') {
		const detected = detectBundleFromParts(parts);
		if (detected === 'partial') {
			pkg = 'partial';
			parts = ['head', 'paws', 'tail', 'arm_sleeves'];
		} else if (detected === 'mini_partial') {
			pkg = 'mini_partial';
			parts = ['head', 'paws', 'tail'];
		}
	}

	const active = getActiveParts(pkg, parts);
	const sanitizedFurType =
		(options.hideImportedFur || pkg === 'per_parts') && state.general.furType === 'Imported furs'
			? 'Local faux fur'
			: state.general.furType;

	return {
		...state,
		commissionPackage: pkg,
		selectedParts: parts,
		head: active.includes('head') ? { ...state.head } : { ...INITIAL_HEAD_DATA },
		paws: active.includes('paws') ? { ...state.paws } : { ...INITIAL_PAWS_DATA },
		tail: active.includes('tail') ? { ...state.tail } : { ...INITIAL_TAIL_DATA },
		armSleeves: active.includes('arm_sleeves')
			? { ...state.armSleeves }
			: { ...INITIAL_ARM_SLEEVES_DATA },
		general: {
			...state.general,
			furType: sanitizedFurType
		}
	};
}

export function buildSubmissionPayload(
	state: CommissionFormState,
	options: CommissionFormOptions = {}
): CommissionSubmissionPayload {
	const sanitized = sanitizeFormState(state, options);
	const active = getActiveParts(sanitized.commissionPackage, sanitized.selectedParts);
	const breakdown = calculatePriceBreakdown(
		sanitized.commissionPackage,
		sanitized.selectedParts,
		sanitized.tail.tailSize,
		sanitized.general.furType,
		sanitized.general.furColorCount
	);

	const payload: CommissionSubmissionPayload = {
		commissionPackage: sanitized.commissionPackage,
		estimatedBasePrice: breakdown.totalEstimatedBasePrice,
		formattedPrice: breakdown.formattedTotal,
		activeParts: active,
		general: { ...sanitized.general },
		submittedAt: new Date().toISOString()
	};

	if (active.includes('head')) {
		payload.head = { ...sanitized.head };
	}
	if (active.includes('paws')) {
		payload.paws = { ...sanitized.paws };
	}
	if (active.includes('tail')) {
		payload.tail = { ...sanitized.tail };
	}
	if (active.includes('arm_sleeves')) {
		payload.armSleeves = { ...sanitized.armSleeves };
	}

	return payload;
}

export const MEASUREMENT_MAX_CM = 100;

export function validateMeasurement(
	value: number | '' | null | undefined,
	label: string
): string | null {
	if (value === '' || value === null || value === undefined) {
		return `${label} is required.`;
	}
	const num = Number(value);
	if (!Number.isFinite(num)) {
		return `${label} must be a valid number.`;
	}
	if (num < 0) {
		return `${label} cannot be negative.`;
	}
	if (num === 0) {
		return `${label} must be greater than 0.`;
	}
	if (num > MEASUREMENT_MAX_CM) {
		return `${label} cannot be over ${MEASUREMENT_MAX_CM} cm.`;
	}
	return null;
}

/**
 * Optional measurement: blank is fine, but if a value is entered it must still be valid.
 */
export function validateOptionalMeasurement(
	value: number | '' | null | undefined,
	label: string
): string | null {
	if (value === '' || value === null || value === undefined) {
		return null;
	}
	return validateMeasurement(value, label);
}

export interface ValidationResult {
	isValid: boolean;
	errors: Record<string, string>;
}

/**
 * Validates the form state against the rules specified in AGENTS.md
 */
export function validateCommissionForm(
	state: CommissionFormState,
	options: CommissionFormOptions = {}
): ValidationResult {
	const errors: Record<string, string> = {};
	const active = getActiveParts(state.commissionPackage, state.selectedParts);

	// Per Parts: must have at least one part checked
	if (state.commissionPackage === 'per_parts') {
		if (active.length === 0) {
			errors.selectedParts = 'Please select at least one part for Per Parts commission.';
		} else {
			const detectedBundle = detectBundleFromParts(state.selectedParts);
			if (detectedBundle === 'partial') {
				errors.selectedParts =
					'Selecting Head, Paws, Tail, and Arm Sleeves automatically qualifies as a Partial bundle. Please select the Partial package.';
			} else if (detectedBundle === 'mini_partial') {
				errors.selectedParts =
					'Selecting Head, Paws, and Tail automatically qualifies as a Mini Partial bundle. Please select the Mini Partial package.';
			}
		}
	}

	// Head validation
	if (active.includes('head')) {
		const headCircError = validateOptionalMeasurement(
			state.head.headCircumference,
			'Head circumference (cm)'
		);
		if (headCircError) errors.headCircumference = headCircError;

		const headHeightError = validateOptionalMeasurement(state.head.headHeight, 'Head height (cm)');
		if (headHeightError) errors.headHeight = headHeightError;
	}

	// Paws validation
	if (active.includes('paws')) {
		if (!state.paws.fingerCount) {
			errors.fingerCount = 'Please select a finger count.';
		}
	}

	// Tail validation
	if (active.includes('tail')) {
		if (!state.tail.tailSize) {
			errors.tailSize = 'Please choose a tail size.';
		}
	}

	// Arm Sleeves validation
	if (active.includes('arm_sleeves')) {
		const armLengthError = validateOptionalMeasurement(state.armSleeves.armLength, 'Arm length (cm)');
		if (armLengthError) errors.armLength = armLengthError;

		const upperArmError = validateOptionalMeasurement(
			state.armSleeves.upperArmCircumference,
			'Upper arm circumference (cm)'
		);
		if (upperArmError) errors.upperArmCircumference = upperArmError;

		const wristWidthError = validateOptionalMeasurement(state.armSleeves.wristWidth, 'Wrist width (cm)');
		if (wristWidthError) errors.wristWidth = wristWidthError;
	}

	// General validation (Step 4 - Always visible)
	if (!state.general.characterNameSpecies.trim()) {
		errors.characterNameSpecies = 'Character name and species are required.';
	}

	if (state.general.refSheetType === 'url' && !state.general.refSheetUrl.trim()) {
		errors.refSheet = 'Please provide a character reference sheet URL.';
	} else if (
		state.general.refSheetType === 'upload' &&
		!state.general.refSheetFileName &&
		!state.general.refSheetUrl
	) {
		errors.refSheet = 'Please upload a reference sheet image file.';
	}

	if (!state.general.furType) {
		errors.furType = 'Please select a fur type.';
	} else if (options.hideImportedFur && state.general.furType === 'Imported furs') {
		errors.furType = 'Imported furs are currently unavailable.';
	} else if (state.commissionPackage === 'per_parts' && state.general.furType === 'Imported furs') {
		errors.furType = 'Imported furs are only available for Mini Partial and Partial packages.';
	}

	if (!state.general.furColorCount) {
		errors.furColorCount = 'Please specify the fur color count.';
	}

	if (!state.general.artisticLiberty) {
		errors.artisticLiberty = 'Please select an artistic liberty preference.';
	}

	if (!state.general.contactName.trim()) {
		errors.contactName = 'Your name or handle is required.';
	}

	if (!state.general.contactValue.trim()) {
		errors.contactValue = `Primary contact details (${state.general.contactMethod}) are required.`;
	}

	if (!state.general.shippingDestination.trim()) {
		errors.shippingDestination = 'Country / shipping destination is required.';
	}

	if (!state.general.agreeToTerms) {
		errors.agreeToTerms = 'You must confirm you are 18+ and agree to the Terms of Service.';
	}

	return {
		isValid: Object.keys(errors).length === 0,
		errors
	};
}