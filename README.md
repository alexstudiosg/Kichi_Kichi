# IBB × Kichi Event Schedule PWA

A mobile-first, installable event schedule built from **IBB x Kichi Schedule & Manpower Allocation-Updated.xlsx**.

## Included

- Branded launch splash screen and custom Home Screen icon
- First-launch role and name selection
- Personalised **My Schedule** with highlighted assignments
- Complete schedule visible to everyone
- People and roles directory
- External dancers clearly separated from RE&S personnel
- Venue view and Google Maps directions
- Dancer capacity alerts, call times and open-slot warnings
- Notification centre and app icon badge
- On-device reminder test and service-worker push support
- Offline caching
- Calendar `.ics` export for timed activities
- Official public event-page link

## Corrected role definitions

- Richard — **Photographer**
- Beatrice — **Video Assistant (Lighting Assistant)**
- HAM expanded as **Tsukimi Hamburg**
- Dancers are shown as **External Dancers**

## Publish on GitHub Pages

1. Replace the repository files with the contents of this folder.
2. Keep `index.html` in the repository root.
3. In GitHub, open **Settings → Pages**.
4. Select **Deploy from a branch**, then `main` and `/(root)`.
5. Open the published URL on the phone and choose **Add to Home Screen**.

All paths are relative, so the project works under a GitHub Pages project path such as `/Kichi/`.

## Notifications

The static PWA can show test notifications and reminders while the app is active. The included service worker is ready to receive Web Push messages, but reliable scheduled reminders while the app is fully closed require a small push-notification backend.
