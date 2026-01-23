export interface adeLoginRequest {
    user_name: string;
    user_password: string;
}

export interface adePreparingBox_Insert_Request {
    session: string;
    consign_prep_data: consign_prep_data;
}

interface consign_prep_data {
    rname1: string;
    rcountry: string;
    rzipcode: string;
    rcity: string;
    rstreet: string;
    rphone: string;
    references: string;
    quantity: number;
    weight: number;
}

export interface adePreparingBox_GetConsignLabels_Request {
    session: string;
    id: string;
    mode: string;
}

export interface adeLogoutRequest {
    session: string;
}
