import urllib.request
import json
import time

# Give Vercel 10 seconds to complete deployment
print("Waiting 10 seconds for Vercel deployment...")
time.sleep(10)

url = "https://gym-saas-src.vercel.app/api/auth/login"

def test_login(payload, name):
    print(f"\n--- Testing Live Vercel {name} ---")
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            'Content-Type': 'application/json',
            'User-Agent': 'MacroMate-Tester'
        },
        method='POST'
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode('utf-8')
            print(f"Status: {resp.status}")
            print(f"Response: {body[:300]}")
    except Exception as e:
        print(f"Error testing {name}: {e}")

test_login({"email": "trainer@macromate123", "password": "password123"}, "Trainer Login")
test_login({"member_id": "MM-2026-00001", "password": "password123"}, "Client Login")
