# Same Frame

[Open Same Frame](https://peterkuo.github.io/same-frame/) · [App directory](https://peterkuo.github.io/webApps/)

Take turns behind the camera. Take a picture of a friend, swap places and align the background with the faint first photo. Shoot as many times as you want. Hold the viewfinder to hide the guide. Change its opacity in **? → Preferences** (default 30%). The circular arrow starts a new composition without deleting photos.

## Framing and camera access

Use a camera and a secure browser context (HTTPS or localhost). Allow camera access. No microphone is requested. Phone and tablet browsers prefer the rear camera. Desktop users can use a webcam, mouse and Space. Take each set in the same orientation. If the camera aspect ratio changes, turn back or start a new composition.

The JPEG comes from the complete frame displayed on the canvas, without the guide. Empty margins are outside the photo. The camera stream sets the resolution and may offer less detail than a native still camera. This is a visual guide. Moving the camera or subject can still change perspective.

## Photos and privacy

Choose **? → Preferences → Saving photos**. The default, **Save later**, keeps the camera ready without opening a menu. **After each shot** opens the system share sheet with the latest JPEG. **After each set** opens it when you tap **New frame**, with the remaining photos from the current composition. On iPhone, tap **Save Image** in the share sheet to add photos to Photos. Cancelling keeps the pictures in the app. If sharing cannot open, the app selects those pictures for another attempt or a download.

Tap the thumbnail to review photos. Tap to enlarge, check the photos you want and choose **Download** (JPEG or a ZIP of multiple JPEGs) or **Share** when file sharing is available. Sharing does not prove that a copy was saved. Check the destination before deleting anything.

Photos are kept in this browser’s IndexedDB, not automatically added to the system photo library. Anyone with access to this browser profile may be able to see them. Clearing site data, storage pressure or private browsing can remove them. If storage fails, download before leaving the page. Pictures are not uploaded by the app or embedded in its offline download. Camera and storage access from a local file depend on the browser. The installed app and browser may use separate storage.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/same-frame/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, user input and actions. Local previews, offline launches and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** in the installed app to upgrade it. If you have work in progress, reopen the app after finishing. Both modes can use their last complete copy offline. Clearing site data can remove cached versions.

To keep a version, download its offline HTML before updating. The saved file stays on that version even when connected to the internet. Keep the old file and download a new copy after updating the website.

With the page focused, use Ctrl+S, ⌘S or **? → Download offline HTML**. Open the saved file in a browser with JavaScript enabled. Download it again for updates.

For iPhone and iPad, use Safari’s Share menu and Add to Home Screen. For Android phones and tablets, open Chrome’s menu and choose Install or Add to Home screen. Launch once online to cache the app.

Automatic uses the browser’s primary language or English if unsupported. Choose from 18 languages. The browser stores your language, opacity and saving preferences locally when available.

## Version history

Open Help (?) and expand **Version history** while online. The three most recent older releases appear first. Choose **Open** to try a fixed version in a separate tab or **Download** to keep its standalone HTML. Each release has separate preferences. Your current tab and installed version stay in place.

On an authorized release, `node tools/publish.mjs` archives the previous published build and keeps the preview number. Verify the previous deployment first. To backfill a reviewed release, run `node tools/history.mjs <full-commit-id>` with its confirmed Git ID on the history of `origin/main`. Check the resulting `history/index.json`, matching HTML, license and isolated storage. Exclude unsafe versions in `tools/blocked-versions.json` and remove their files and index entries.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root.

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Check that origin/main reflects the last push. The first preview uses v001. Changes after a release use its next number. Starting the preview server also prepares the version and offline build. Repeat the preparation command after edits to regenerate the download without advancing the number. An unchanged published checkout keeps its original version.

For the optional end-to-end test, use a local Playwright installation and Edge, start the preview, set TEST_ORIGIN to http://127.0.0.1:4173/ and run `node tools/camera-test.mjs`. You can set PLAYWRIGHT_PATH to the Playwright module directory. This uses synthetic input in a temporary browser profile.

Open [the preview](http://127.0.0.1:4173/). A different port can be passed as the last argument. After release authorization, use `node tools/publish.mjs` on clean main with the confirmed origin. The publisher always checks the names before archiving or pushing and verifies the preview number against the remote. The publisher uses the sibling webapp-kit and webApps checkouts and authenticated GitHub CLI to verify the public deployment and update the shared directory. Retry the same command after fixing a failed sync. Check the live UI separately.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
