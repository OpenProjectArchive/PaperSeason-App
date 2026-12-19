# Paper Season — React Native

[한국어 개발 안내](README.ko.md)

A React Native / TypeScript / Expo SDK 58 implementation of Paper Season. Uses native React Native components, not Capacitor or a WebView.

The source is written, but dependencies and native builds have not been verified: installation was stopped due to insufficient disk space, at the user's request. See the Korean guide for setup, verification limits and next steps.

```sh
npm install
npx expo install --check
npm run typecheck
npm test
npm start
```

`npm run web` starts the React Native Web preview on port 8082 after installation. The earlier preview on port 4173 belongs to the previous Capacitor implementation.
