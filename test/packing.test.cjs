const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateParcel } = require('../dist/utils/packing/validateParcel');
const GLSController = require('../dist/controllers/gls.controller').default;
const axios = require('axios');

const item = { sku: 'TEST', price: 10, weight: 1, quantity: 1, dimensions: [20, 5, 10] };

for (const [code, suggestedCarrier] of [
    ['gls', 'GLS'],
    ['dpd', 'DPD'],
    ['inpost-paczkomat', 'Paczkomaty: A'],
    ['unknown', 'GLS'],
]) {
    test('BaseLinker carrier for ' + code, () => {
        assert.deepEqual(validateParcel([item], code), { suggestedCarrier, parcelsNeeded: 1 });
    });
}

test('DPD weight limit splits parcels and invalid dimensions stop packing', () => {
    assert.equal(validateParcel([{ ...item, weight: 16, quantity: 2 }], 'dpd').parcelsNeeded, 2);
    assert.equal(validateParcel([{ ...item, dimensions: [0, 5, 5] }], 'gls').parcelsNeeded, 0);
});

test('GLS label keeps the vertical PDF format and Base64 payload', async () => {
    const gls = new GLSController();
    gls.soapClient = {
        async adePreparingBox_GetConsignLabelsAsync(request) {
            assert.deepEqual(request, { session: 'test', id: '42', mode: 'roll_160x100_vertical_pdf' });
            return [{ return: { labels: 'JVBERg==' } }];
        },
    };
    assert.equal(await gls.getConsignLabel('test', '42'), 'JVBERg==');
});

test('BaseLinker getOrders preserves form encoding', async (t) => {
    process.env.DOTENV_CONFIG_PATH = '.env.example';
    process.env.BASELINKER_API_TOKEN = 'test';
    const BaselinkerController = require('../dist/controllers/baselinker.controller').default;
    t.mock.method(axios, 'post', async (url, body, config) => {
        assert.equal(url, 'https://api.baselinker.com/connector.php');
        assert.equal(config.headers['X-BLToken'], 'test');
        assert.equal(config.headers['Content-Type'], 'application/x-www-form-urlencoded');
        const form = new URLSearchParams(body);
        assert.equal(form.get('method'), 'getOrders');
        assert.deepEqual(JSON.parse(form.get('parameters')), {
            order_id: '42+7', include_custom_extra_fields: true,
        });
        return { data: { orders: [{ order_id: 42 }] } };
    });
    const order = await new BaselinkerController().getOrderFromApi('42+7');
    assert.equal(order.order_id, 42);
});
