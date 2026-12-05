import zipfile
import os

apks = [
    r"C:\Users\VICTUS\Desktop\MacroMate\Vyayamai-v1.0.0-release.apk",
    r"C:\Users\VICTUS\Desktop\MacroMate\MacroMate-v1.0.apk",
    r"C:\Users\VICTUS\Desktop\MacroMate\vyayam from Anshul Nagpure"
]

for apk_path in apks:
    print(f"\n--- Checking {os.path.basename(apk_path)} ---")
    if not os.path.exists(apk_path):
        print("  File not found!")
        continue

    mtime = os.path.getmtime(apk_path)
    size = os.path.getsize(apk_path)
    print(f"  Size: {size} bytes, Modified Time: {mtime}")

    with zipfile.ZipFile(apk_path, 'r') as z:
        bundle_data = z.read("assets/index.android.bundle")
        print(f"  Bundle size inside APK: {len(bundle_data)} bytes")

        has_vyayamai = b"Vyayamai" in bundle_data
        has_local_ip = b"10.114.189.190" in bundle_data
        has_old_temp = b"VyayamaiTemp" in bundle_data

        print(f"  Contains 'Vyayamai': {has_vyayamai}")
        print(f"  Contains old local IP '10.114.189.190': {has_local_ip}")
        print(f"  Contains old component name 'VyayamaiTemp': {has_old_temp}")

