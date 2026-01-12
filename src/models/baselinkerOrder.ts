export interface CustomExtraFieldFile {
    title: string;
    url: string;
}

export type CustomExtraFields = {
    [id: string]: string | CustomExtraFieldFile;
};

export interface GetNewReceiptsResponse {
    receipts: [
        {
            receipt_id: number;
            receipt_full_nr: string;
            order_id: number;
        },
    ];
}

export interface BaselinkerProduct {
    storage: string;
    storage_id: number;
    order_product_id: number;
    product_id: string;
    variant_id: string;
    name: string;
    sku: string;
    ean: string;
    location: string;
    warehouse_id: number;
    auction_id: string;
    attributes: string;
    price_brutto: number;
    tax_rate: number;
    quantity: number;
    weight: number;
    height: number;
    width: number;
    length: number;
    bundle_id: number;
    images: Record<string, string> | null;
}

export interface BaselinkerOrderProps {
    order_id: number;
    shop_order_id: number;
    external_order_id: string;
    order_source: string;
    order_source_id: number;
    order_source_info: string;
    order_status_id: number;
    date_add: number;
    date_confirmed: number;
    date_in_status: number;
    confirmed: boolean;
    user_login: string;
    currency: string;
    payment_method: string;
    payment_method_cod: string;
    payment_done: string;
    user_comments: string;
    admin_comments: string;
    email: string;
    phone: string;
    delivery_method: string;
    delivery_price: string;
    delivery_package_module: string;
    delivery_package_nr: string;
    delivery_fullname: string;
    delivery_company: string;
    delivery_address: string;
    delivery_postcode: string;
    delivery_city: string;
    delivery_state: string;
    delivery_country: string;
    delivery_country_code: string;
    delivery_point_id: string;
    delivery_point_name: string;
    delivery_point_address: string;
    delivery_point_postcode: string;
    delivery_point_city: string;
    invoice_fullname: string;
    invoice_company: string;
    invoice_nip: string;
    invoice_address: string;
    invoice_postcode: string;
    invoice_city: string;
    invoice_state: string;
    invoice_country: string;
    invoice_country_code: string;
    want_invoice: number;
    extra_field_1: string;
    extra_field_2: string;
    custom_extra_fields: CustomExtraFields;
    order_page: string;
    pick_state: number;
    pack_state: number;
    products: BaselinkerProduct[];
}

export default class BaselinkerOrder {
    public value: BaselinkerOrderProps;

    constructor(props: BaselinkerOrderProps) {
        this.value = props;
    }

    public async setOrderField(
        fieldType: string,
        fieldId: string,
        fieldContent: string | File,
    ) {}
}
