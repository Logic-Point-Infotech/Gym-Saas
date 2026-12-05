import urllib.request
import json

url = "https://gym-saas-src.vercel.app/api/auth/register"

payload = {
    "name": "New Athlete",
    "email": "newathlete@macromate.com",
    "password": "password123",
    "age": 25,
    "gender": "male",
    "height_cm": 175,
    "weight_kg": 72,
    "fitness_goal": "muscle_gain",
    "role": "client"
}

print("Testing Registration on Live Vercel API...")
data = json.dumps(payload).encode('utf-8')
req = urllib.request.Request(
    url,
    data=data,
    headers={'Content-Type': 'application/json', 'User-Agent': 'MacroMate-Tester'},
    method='POST'
)

try:
    with urllib.request.urlopen(req, timeout=15) as resp:
        print(f"Status: {resp.status}")
        print(f"Response: {resp.read().decode('utf-8')}")
except Exception as e:
    print(f"Error testing registration: {e}")

