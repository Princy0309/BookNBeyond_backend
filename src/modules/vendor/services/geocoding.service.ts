interface GeocodeResult {
    state: string;
    latitude: number;
    longitude: number;
}

export async function geocodeAddressToState(
    addressLine: string,
    city: string
): Promise<GeocodeResult | null> {
    const query = encodeURIComponent(`${addressLine}, ${city}, India`);
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${query}&addressdetails=1&limit=1`;

    const response = await fetch(url, {
        headers: {
            "User-Agent": "BookNBeyond-VendorVerification/1.0 (college project)",
        },
    });

    if (!response.ok) {
        return null;
    }

    const results = await response.json();

    if (!Array.isArray(results) || results.length === 0) {
        return null;
    }

    const match = results[0];
    const state = match.address?.state;

    if (!state) {
        return null;
    }

    return {
        state,
        latitude: parseFloat(match.lat),
        longitude: parseFloat(match.lon),
    };
}