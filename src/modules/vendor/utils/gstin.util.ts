const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const CHAR_VALUES = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function isValidGstin(gstin: string): boolean {
    gstin = gstin.trim().toUpperCase();
    if (!GSTIN_SHAPE.test(gstin)) {
        return false;
    }


    let sum = 0;
    for (let i = 0; i < 14; i++) {
        const charValue = CHAR_VALUES.indexOf(gstin[i]!);
        const factor = i % 2 === 0 ? 1 : 2;
        const product = charValue * factor;
        const digit = Math.floor(product / 36) + (product % 36);
        sum += digit;
    }

    const checksum = (36 - (sum % 36)) % 36;
    const expectedChar = CHAR_VALUES[checksum];

    return expectedChar === gstin[14];
}