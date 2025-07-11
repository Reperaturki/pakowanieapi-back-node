import { CombinedProductWithAllRequiredData } from '../controllers/packing.controller';

const parcelLockerSizes = [
    {
        name: 'A',
        dimensions: [8, 38, 64],
        maxWeight: 25,
        maxVolume: 8 * 38 * 64,
    },
    {
        name: 'B',
        dimensions: [19, 38, 64],
        maxWeight: 25,
        maxVolume: 19 * 38 * 64,
    },
    {
        name: 'C',
        dimensions: [41, 38, 64],
        maxWeight: 25,
        maxVolume: 41 * 38 * 64,
    },
];

export function canFitInParcelLocker(
    product: { dimentions: number[]; sku: string; price: number },
    locker: { dimensions: number[] },
): boolean {
    if (product.sku === '' && product.price <= 0) return true;

    const sortedProductDimensions = [...product.dimentions].sort(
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
            !product.dimentions ||
            product.dimentions.length !== 3 ||
            product.dimentions.some((dim) => dim <= 0)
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
            product.dimentions.reduce((a, b) => a * b) * product.quantity;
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
                } o wymiarach ${product.dimentions.join(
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

    // Szukamy najmniejszej skrytki, do której można zmieścić produkty
    for (const locker of parcelLockerSizes) {
        const lockerCapacity = locker.maxVolume * 0.75; // 75% maksymalnej pojemności
        parcelsNeeded = Math.ceil(totalVolume / lockerCapacity);

        if (
            parcelsNeeded > 0 &&
            parcelsNeeded * lockerCapacity >= totalVolume &&
            products.every((product) => canFitInParcelLocker(product, locker))
        ) {
            // Znalazłeś odpowiednią liczbę paczek dla tej skrytki
            break;
        }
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
