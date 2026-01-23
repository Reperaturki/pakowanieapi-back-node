import {
    adeLoginRequest,
    adePreparingBox_Insert_Request,
    adePreparingBox_GetConsignLabels_Request,
    adeLogoutRequest,
} from '../models/glsWSDL';
import * as soap from 'soap';

export default class GLSController {
    private WSDL = process.env.GLS_WSDL!;
    private soapClient?: soap.Client;

    private async getClient(): Promise<soap.Client> {
        if (!this.soapClient) {
            this.soapClient = await soap.createClientAsync(this.WSDL);
        }
        return this.soapClient;
    }

    public async loginUser() {
        try {
            const client = await this.getClient();

            const loginData: adeLoginRequest = {
                user_name: process.env.GLS_LOGIN!,
                user_password: process.env.GLS_PASSWORD!,
            };

            const [adeLoginResponse] = await client.adeLoginAsync(loginData);
            const session = adeLoginResponse.return.session;

            return session;
        } catch (e) {
            throw new Error(`GLS | Error while loginUser ${e}`);
        }
    }

    public async insertPreparingBox(
        requestData: adePreparingBox_Insert_Request,
    ) {
        try {
            const client = await this.getClient();

            const [adePreparingBox_Insert_Response] =
                await client.adePreparingBox_InsertAsync(requestData);
            const parcelId = adePreparingBox_Insert_Response.return.id;

            return parcelId;
        } catch (e) {
            throw new Error(`GLS | Error while insertingPreparingBox ${e}`);
        }
    }

    public async getConsignLabel(sessionId: string, parcelId: string) {
        try {
            const client = await this.getClient();

            const labelData: adePreparingBox_GetConsignLabels_Request = {
                session: sessionId,
                id: parcelId,
                mode: 'roll_160x100_vertical_pdf',
            };

            const [adePreparingBox_GetConsignLabels_Response] =
                await client.adePreparingBox_GetConsignLabelsAsync(labelData);
            const labelBase64 =
                adePreparingBox_GetConsignLabels_Response.return.labels;

            return labelBase64;
        } catch (e) {
            throw new Error(`GLS | Error while gettingLabel ${e}`);
        }
    }
    
    public async logoutUser(sessionId: string) {
        try {
            const client = await this.getClient();

            const logoutData: adeLogoutRequest = {
                session: sessionId,
            };

            await client.adeLogoutAsync(logoutData);

        } catch (e) {
            throw new Error(`GLS | Error while logging out user ${e}`);
        }
    }
}
