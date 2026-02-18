import requests
import json
import time

BASE_URL = "http://localhost:5178/api"

def login():
    try:
        response = requests.post(f"{BASE_URL}/Auth/login", json={
            "email": "admin@peevee.com",
            "password": "Admin@123"
        })
        if response.status_code == 200:
            return response.json().get("token")
        else:
            print(f"Login failed: {response.text}")
            return None
    except Exception as e:
        print(f"Login error: {e}")
        return None

def verify():
    print("Waiting for server to start...")
    time.sleep(3) 

    token = login()
    if not token:
        print("Skipping verification due to login failure.")
        return

    headers = {"Authorization": f"Bearer {token}"}

    # 1. Get All Formulas
    print("\nFetching Formulas...")
    resp = requests.get(f"{BASE_URL}/Formulas", headers=headers)
    if resp.status_code == 200:
        formulas = resp.json()
        print(f"Found {len(formulas)} formulas:")
        for f in formulas:
            print(f" - {f['name']}: {f['expression']}")
        
        expected_names = ["TotalPick", "LossEfficiency", "TotalEfficiency"]
        found_names = [f['name'] for f in formulas]
        if all(name in found_names for name in expected_names):
            print("SUCCESS: All expected formulas present.")
        else:
            print(f"FAILURE: Missing formulas. Found: {found_names}")

    else:
        print(f"Failed to get formulas: {resp.text}")

    # 2. Test Loss Efficiency Evaluation
    print("\nTesting Loss Efficiency Evaluation (90/480 * StopMinutes)...")
    # 90/480 = 0.1875. If StopMinutes = 100, Result should be 18.75
    test_payload = {
        "expression": "(90.0 / 480.0) * StopMinutes",
        "parameters": { "StopMinutes": 100 }
    }
    
    resp = requests.post(f"{BASE_URL}/Formulas/test", json=test_payload, headers=headers)
    if resp.status_code == 200:
        result = resp.json().get("result")
        print(f"Loss Eff Result (Input 100): {result}")
        if abs(result - 18.75) < 0.001:
            print("SUCCESS: Loss Efficiency calculated correctly.")
        else:
            print(f"FAILURE: Expected 18.75, got {result}")
    else:
        print(f"Failed to test formula: {resp.text}")

if __name__ == "__main__":
    verify()
