export type IfscLookupResult =
    | { status: "FOUND"; bankName: string }
    | { status: "NOT_FOUND" }
    | { status: "UNAVAILABLE" };

export async function lookupIfscBank(ifscCode: string): Promise<IfscLookupResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
        const response = await fetch(`https://ifsc.razorpay.com/${ifscCode}`, {
            signal: controller.signal,
        });

        if (response.status === 404) {
            return { status: "NOT_FOUND" };
        }

        if (!response.ok) {
            return { status: "UNAVAILABLE" };
        }

        const data = await response.json();
        if (!data || typeof data.BANK !== "string") {
            return { status: "UNAVAILABLE" };
        }
        return { status: "FOUND", bankName: data.BANK };
    } catch {
        return { status: "UNAVAILABLE" };
    } finally {
        clearTimeout(timeout);
    }
}