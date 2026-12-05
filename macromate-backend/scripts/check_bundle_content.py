import os

bundle_path = r"C:\Users\VICTUS\Desktop\MacroMate\android\app\src\main\assets\index.android.bundle"

if not os.path.exists(bundle_path):
    print("Bundle file does not exist!")
else:
    with open(bundle_path, 'rb') as f:
        content = f.read()

    print("Bundle size:", len(content))

    search_terms = [b'Vyayamai', b'Vyayamai Memberships', b'Find Personal Trainer', b'Complete Blood Count', b'10.114.189.190', b'MacroMate']

    for term in search_terms:
        found = term in content
        print(f"Term '{term.decode()}' found: {found}")

