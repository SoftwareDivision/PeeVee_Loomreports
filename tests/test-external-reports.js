const http = require('http');

// Configuration
const API_BASE_URL = 'http://localhost:5178/api/Reports';
const TEST_DATE = new Date().toISOString().split('T')[0]; // Today

// Helper to make POST request
function post(endpoint, body) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const options = {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': data.length
            }
        };

        const req = http.request(`${API_BASE_URL}/${endpoint}`, options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try {
                        resolve(JSON.parse(responseData));
                    } catch (e) {
                        reject(`Failed to parse JSON for ${endpoint}: ${responseData}`);
                    }
                } else {
                    reject(`${endpoint} failed with status ${res.statusCode}: ${responseData}`);
                }
            });
        });

        req.on('error', (e) => reject(e.message));
        req.write(data);
        req.end();
    });
}

async function runTests() {
    console.log(`Running External Reports API Tests against ${API_BASE_URL}...`);
    console.log(`Test Date: ${TEST_DATE}\n`);

    const payload = {
        fromDate: TEST_DATE,
        toDate: TEST_DATE
    };

    // Test 1: GetDataGLM
    try {
        console.log('Testing GetDataGLM...');
        const glm = await post('GetDataGLM', payload);
        console.log('✅ GLM Response:', JSON.stringify(glm));
        if (!glm.labels || !glm.series || glm.series.length !== 3) {
            console.error('❌ GLM structure invalid!');
        }
    } catch (e) {
        console.error('❌ GetDataGLM Error:', e.message || e);
    }

    // Test 2: GetDataGSM
    try {
        console.log('\nTesting GetDataGSM...');
        const gsm = await post('GetDataGSM', payload);
        console.log('✅ GSM Response:', JSON.stringify(gsm));
        if (!gsm.labels || !gsm.series || gsm.series.length !== 3) {
            console.error('❌ GSM structure invalid!');
        }
    } catch (e) {
        console.error('❌ GetDataGSM Error:', e.message || e);
    }

    // Test 3: GetAVGCount
    try {
        console.log('\nTesting GetAVGCount...');
        const count = await post('GetAVGCount', payload);
        console.log('✅ Count Response:', JSON.stringify(count));
        if (!count.labels || !count.series || count.series.length !== 3) {
            console.error('❌ Count structure invalid!');
        }
    } catch (e) {
        console.error('❌ GetAVGCount Error:', e.message || e);
    }
}

runTests();
