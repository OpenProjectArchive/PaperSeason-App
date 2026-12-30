# Paper Season — React Native 앱

기존 PaperSeason의 공식 학회 자료를 사용하는 **React Native + TypeScript + Expo SDK 58** 앱 소스입니다. 앱 화면은 `View`, `Text`, `FlatList`, `Pressable`, `Modal`로 새로 작성했습니다. Capacitor와 WebView를 사용하지 않습니다.

## 현재 상태

의존성 설치와 `npx expo-doctor` 진단(20개 항목 전부 통과), 타입 검사, 테스트, Android·iOS 번들 내보내기(`npx expo export`), Android 네이티브 프로젝트 생성(`npx expo prebuild`)까지 확인했습니다. React Native Web 화면도 실행해 확인했습니다. 네이티브 앱 실행과 스토어 빌드는 아직 하지 않았고, iOS 프로젝트 생성은 macOS에서만 가능합니다.

확인한 범위는 순수 TypeScript 로직 테스트와 TSX 구문·로컬 파일 연결입니다. `npm run typecheck`, Expo 의존성 검사, 화면 테스트, Android·iPhone에서의 알림·공유 검증은 설치를 마친 뒤 진행해야 합니다. 템플릿 앱 아이콘도 최종 디자인으로 교체해야 합니다.

## 작성한 화면과 기능

- **일정**: 학회·워크숍 구분, 검색, 연구 분야·일정 유형·관심 학회 필터
- **다가오는 일정 / 지난 일정**: 기본 목록에 종료된 일정을 섞지 않고, 지난 일정은 실제 일정이 있었던 연도와 월로 분리
- **관심 학회**: 연도별 학회 저장·해제, 가까운 마감, 전체 일정
- **일정 상세**: 공식 날짜와 원래 시각, KST 비교, 전체 투고 과정, 공식 출처
- **설정**: 한국어·영어, 마감 1·3·7일 전 알림, 자료 확인 날짜
- **워크숍**: 공식 목록의 모든 워크숍과 학회 공통 일정을 일정·달력·관심 등록·알림에 함께 표시
- **자동 갱신**: 앱을 열 때 PaperSeason-Web이 공개한 최신 일정을 받아 저장하고, 오프라인에서는 마지막으로 받은 일정을 표시
- **로컬 저장**: AsyncStorage로 관심 학회·언어·알림 설정 유지, 읽기·쓰기 실패 시 재시도
- **알림 연결 코드**: 직접 켠 뒤 최대 60개 예약, 날짜만 있는 일정·심사위원 전용·공식 날짜 충돌 제외, 설정 변경 시 재예약
- **캘린더 공유 연결 코드**: 날짜·시각을 보존한 ICS 파일을 기기 공유 화면으로 전달

일정 행은 위쪽 여백을 늘리지 않고 아래쪽에 여유를 뒀습니다. 네이티브 실행 화면에서 실제 높이는 추가 검수해야 합니다.

## 공간 확보 후 실행

Node.js 24 LTS와 충분한 디스크 공간을 준비하세요. 패키지 설치에 1~2GB 이상의 여유를 권장하며, Android Studio·SDK까지 설치하려면 더 많은 공간이 필요합니다.

```sh
npm install
npx expo install --check
npm run typecheck
npm test
npm start
```

터미널에 표시되는 QR을 같은 Wi-Fi에 연결된 휴대폰의 호환되는 Expo Go로 여세요. Expo Go의 지원 SDK가 프로젝트 SDK와 일치해야 합니다. 실제 스토어 앱은 Expo Go와 별도로 빌드해야 하며, 플러그인·권한은 development build에서도 확인하세요.

Codex 안에서 화면을 확인할 때는 다음 명령을 사용합니다.

```sh
npm run web
```

기본 주소는 `http://localhost:8082`입니다. React Native Web은 같은 화면 코드를 브라우저에서 표시하며, 웹사이트를 앱 안에 넣는 방식과 다릅니다. 웹에서는 로컬 기기 알림이 비활성화되고, 캘린더는 ICS 파일로 다운로드됩니다. 현재 열려 있는 `127.0.0.1:4173`은 이전 Capacitor 미리보기입니다.

## 설치 없이 실행할 수 있는 로직 테스트

```sh
npm test
```

Node.js의 TypeScript 구문 제거 기능을 사용하므로 외부 패키지 설치 없이 실행할 수 있습니다. 시간대·지난 일정 필터·검색·관심 학회·알림 계획·ICS 내보내기·저장 설정을 검증합니다. 이 테스트가 네이티브 화면이나 OS 알림 동작을 검증하는 것은 아닙니다.

## Android·iOS 빌드

개발 환경을 준비한 뒤 로컬에서 생성·빌드할 수 있습니다.

```sh
npx expo run:android
# iOS 로컬 빌드는 Mac + Xcode에서 실행
npx expo run:ios
```

### 클라우드 빌드 (Expo Build, 옛 EAS Build)

`eas.json`에 세 가지 프로필이 있습니다. `development`는 개발 클라이언트용, `preview`는 설치해서 돌려보는 Android APK, `production`은 스토어용 빌드(Android는 .aab)입니다. `cli.appVersionSource`가 `remote`라 `versionCode`와 `buildNumber`는 Expo 서버가 관리하며, `production` 프로필의 `autoIncrement`가 빌드마다 하나씩 올립니다. 그래서 앱 설정에는 두 값을 적지 않습니다. 사용자에게 보이는 이름은 `app.json`의 `version`입니다.

처음 빌드할 때는 Expo 계정이 필요하고, 아래 순서로 진행합니다. 계정 로그인부터는 이 저장소 밖의 작업입니다.

```sh
npm install --global eas-cli
eas login                      # Expo 계정
eas init                       # 프로젝트를 계정에 연결, app.json에 projectId 기록
eas build --profile preview --platform android    # 설치용 APK
eas build --profile production --platform android # Play 스토어용 .aab
eas build --profile production --platform ios     # Apple Developer 계정 필요
```

Android 키스토어는 없으면 Expo가 만들어 서버에 보관합니다. iOS 빌드는 EAS CLI가 물을 때 Apple Developer 계정으로 로그인해야 하고, App Store 배포에는 연 $99 멤버십이 필요합니다. Play 스토어 업로드에는 $25 등록비가 필요하지만 빌드 자체에는 필요 없습니다. 스토어 제출은 `eas submit --profile production --platform android`로 하며, iOS는 App Store Connect에서 앱을 만든 뒤 `eas.json`의 `submit.production.ios.ascAppId`에 그 ID를 적어야 합니다.

로컬 빌드는 `npx expo run:android`(Android Studio·JDK 필요)와 `npx expo run:ios`(Mac·Xcode 26.4 이상)로 합니다. `development` 프로필을 쓰려면 먼저 `npx expo install expo-dev-client`가 필요합니다. 아직 어떤 빌드도 실행한 적이 없습니다.

### 빌드 전 점검

```sh
npm ci
npx expo install --check   # SDK 58과 맞지 않는 패키지 확인, --fix로 교정
npx expo-doctor            # 설정·의존성 전반 진단
npm run typecheck
npm test
```

SDK 58 환경 요건은 Node 22.13 이상(짝수 라인), Android 7 이상, iOS 16.4 이상, Xcode 26.4 이상입니다. 신아키텍처는 SDK 55부터 항상 켜져 있어 끌 수 없습니다. Android 릴리스 빌드는 기본으로 코드 축소가 켜지므로, 리플렉션을 쓰는 라이브러리를 추가하면 ProGuard 규칙이 필요할 수 있습니다.

### 설치된 앱에 자료 갱신 보내기

일정 자료는 앱에 함께 묶여 나가므로, 저장소가 매일 갱신돼도 설치된 앱은 그대로입니다. 스토어 심사 없이 자료만 보내려면 무선 업데이트(Expo Update)를 붙여야 합니다.

```sh
npx expo install expo-updates
eas update:configure       # app.json에 updates.url과 runtimeVersion 기록
# 이 설정 뒤에는 새 빌드를 한 번 만들어야 업데이트를 받습니다
eas update --channel production
```

`runtimeVersion.policy`는 `fingerprint`, `appVersion`, `nativeVersion`, `sdkVersion` 중에 고릅니다. 네이티브 코드가 바뀌었는지 자동으로 따져 주는 `fingerprint`가 이 앱처럼 자료만 자주 바뀌는 경우에 맞습니다. 아직 적용하지 않았습니다.

## 자료와 개인정보

`src/data/`는 PaperSeason-Web 저장소가 공개하는 공식 일정 자료의 사본입니다. `.github/workflows/sync-data.yml`이 매일 `scripts/sync-data.mjs`를 실행해 `conferences.json`·`stages.json`·`changes.json`·`sync-status.json`·`workshop-catalog.json`을 내려받고, 내용이 바뀌었을 때만 저장소 관리자(`Myeongjuuu`) 명의로 커밋합니다. `labels.json`·`preparation.json`·`ui-text.json`은 이 앱의 자료라 동기화 대상이 아닙니다. 로그인·광고·분석 SDK·서버 업로드는 추가하지 않았습니다. 저장 데이터는 이 앱의 저장소에만 남고 앱 삭제 시 지워집니다. 기존 웹·Capacitor 앱의 관심 설정이 자동으로 이전되지는 않습니다.

설치된 앱은 함께 묶인 자료로 시작한 뒤, 실행할 때와 한 시간 넘게 지나 다시 열 때 `https://openprojectarchive.github.io/PaperSeason-Web/data`에서 더 새로운 자료를 받아 저장합니다(`src/lib/useDataset.ts`). 그래서 일정 갱신에는 새 빌드가 필요 없습니다. 형식이 맞지 않는 응답은 버리고 기존 자료를 유지합니다. 수동 갱신은 `node scripts/sync-data.mjs`로 실행하고, 내려받기만 확인하려면 `--dry`를 붙이세요. 알림도 앱을 열 때 다시 계산하며, 앱을 장기간 열지 않으면 다음 60개 이후 일정이 자동 보충되지 않습니다. Android의 절전·정확한 알람 권한 설정 등에 따라 알림이 늦어질 수 있습니다.

## 파일 구성

```text
App.tsx                    화면·탭·상세 모달
src/styles.ts              React Native 스타일
src/data/                  공식 일정 사본과 한영 레이블
scripts/sync-data.mjs      PaperSeason-Web 자료 내려받기·검증
src/lib/model.ts           일정·기간·시간대·알림 계획·ICS
src/lib/usePreferences.ts  설정 읽기·쓰기·실패 복구
src/lib/device.ts          휴대폰 알림·파일 공유
src/lib/device.web.ts      웹 미리보기용 동작
tests/model.test.ts        설치 없이 실행하는 핵심 로직 검증
```

프레임워크 및 패키지 버전은 [Expo SDK 58의 호환 목록](https://github.com/expo/expo/blob/sdk-58/packages/expo/bundledNativeModules.json)을 기준으로 작성했습니다. `package-lock.json`이 저장소에 있으므로 설치는 `npm ci`로 하고, 패키지를 더할 때는 `npx expo install`을 써서 SDK에 맞는 버전을 받으세요.
