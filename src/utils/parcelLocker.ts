import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';

export function canFitInParcelLocker(
    product: { dimensions: number[]; sku: string; price: number },
    locker: { dimensions: number[] },
): boolean {
    if (product.sku === '' && product.price <= 0) return true;

    const sortedProductDimensions = [...product.dimensions].sort(
        (a, b) => b - a,
    ); // Sortuj malejąco
    const sortedLockerDimensions = [...locker.dimensions].sort((a, b) => b - a); // Sortuj malejąco

    // Sprawdź, czy wszystkie wymiary produktu mieszczą się w wymiarach skrytki
    return sortedProductDimensions.every(
        (dim, index) => dim <= sortedLockerDimensions[index],
    );
}

export function calculateParcels(
    products: CombinedProductWithAllRequiredData[],
    maxWeight: number = 20,
):
    | { suggestedLocker: string; parcelsNeeded: number }
    | { error: boolean; message: string } {
    if (products.length === 0) {
        return {
            error: true,
            message: 'Brak produktów w zamówieniu',
        };
    }

    const parcelLockerSizes = [
        {
            name: 'A',
            // dimensions: [8, 38, 64],
            dimensions: [6, 36, 62], // Zmniejszone o dwa centymetry w każdą ze stron w celu uwzględnienia opakowania
            maxWeight,
            maxVolume: 8 * 38 * 64,
        },
        {
            name: 'B',
            // dimensions: [19, 38, 64],
            dimensions: [17, 36, 62], // Zmniejszone o dwa centymetry w każdą ze stron w celu uwzględnienia opakowania
            maxWeight,
            maxVolume: 19 * 38 * 64,
        },
        {
            name: 'C',
            // dimensions: [41, 38, 64],
            dimensions: [39, 36, 62], // Zmniejszone o dwa centymetry w każdą ze stron w celu uwzględnienia opakowania
            maxWeight,
            maxVolume: 41 * 38 * 64,
        },
    ];

    let totalVolume = 0;
    let totalWeight = 0;
    const productVolumes = [];

    // Oblicz objętość i wagę wszystkich produktów
    for (const product of products) {
        if (
            !product.dimensions ||
            product.dimensions.length !== 3 ||
            product.dimensions.some((dim) => dim <= 0)
        ) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } nie ma podanych wymaganych wymiarów: ${JSON.stringify(
                    product,
                )}`,
            };
        }

        if (product.weight === 0) {
            return {
                error: true,
                message: `Produkt ${product.sku} nie ma podanej wagi`,
            };
        }

        const productVolume =
            product.dimensions.reduce((a, b) => a * b) * product.quantity;
        totalVolume += productVolume;
        totalWeight += product.weight * product.quantity;

        // Sprawdź, czy każdy produkt pasuje do przynajmniej jednej skrytki
        const fitsInAnyLocker = parcelLockerSizes.some((locker) =>
            canFitInParcelLocker(product, locker),
        );
        if (!fitsInAnyLocker) {
            return {
                error: true,
                message: `Produkt ${
                    product.sku
                } o wymiarach ${product.dimensions.join(
                    'x',
                )} nie zmieści się do automatu paczkowego.`,
            };
        }

        productVolumes.push({
            volume: productVolume,
            quantity: product.quantity,
        });
    }

    let parcelsNeeded = 0;

    const lockerOptions = parcelLockerSizes
        .map((locker) => {
            const lockerCapacity = locker.maxVolume * 0.75;

            // jeśli produkt nie pasuje wymiarowo -> skrytka odpada
            const fitsAll = products.every((p) =>
                canFitInParcelLocker(p, locker),
            );
            if (!fitsAll) {
                return null;
            }

            const needed = Math.ceil(totalVolume / lockerCapacity);

            return {
                lockerName: locker.name,
                locker,
                parcelsNeeded: needed,
                lockerCapacity,
            };
        })
        .filter(Boolean);

    if (lockerOptions.length !== 0) {
        const minParcels = Math.min(
            ...lockerOptions.map((o) => o!.parcelsNeeded),
        );

        const bestOption = lockerOptions
            .filter((o) => o!.parcelsNeeded === minParcels)
            .sort((a, b) => a!.locker.maxVolume - b!.locker.maxVolume)[0];

        parcelsNeeded = bestOption!.parcelsNeeded;
    }

    // Jeśli nie zmieściło się w największej skrytce (C), używamy kolejnych skrytek C
    const largestLocker = parcelLockerSizes[parcelLockerSizes.length - 1];
    const largestLockerCapacity = largestLocker.maxVolume * 0.75;
    if (
        parcelsNeeded === 0 ||
        parcelsNeeded * largestLockerCapacity < totalVolume
    ) {
        parcelsNeeded = Math.ceil(totalVolume / largestLockerCapacity);
    }

    // Sprawdź, czy waga mieści się w limicie, w przeciwnym razie zwiększ liczbę paczek
    const maxWeightPerParcel = largestLocker.maxWeight;
    if (totalWeight / parcelsNeeded > maxWeightPerParcel) {
        parcelsNeeded = Math.ceil(totalWeight / maxWeightPerParcel);
    }

    // Znajdź odpowiednią skrytkę
    const suggestedLocker =
        parcelLockerSizes.find(
            (locker) =>
                locker.maxVolume * 0.75 >= totalVolume / parcelsNeeded &&
                products.every((product) =>
                    canFitInParcelLocker(product, locker),
                ),
        )?.name || largestLocker.name;

    // Ostateczna weryfikacja — upewnij się, że mamy przynajmniej jedną paczkę
    parcelsNeeded = Math.max(1, parcelsNeeded);

    return { suggestedLocker, parcelsNeeded };
}
