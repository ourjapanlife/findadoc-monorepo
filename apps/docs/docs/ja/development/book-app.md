# 予約アプリ

`apps/book` は `book.findadoc.jp` で動く Find a Doc Book です。患者はここでクリニックの受診を予約し、メールのリンクから予約を管理します。ログインする人はいません。管理アプリやクリニックアプリと同じく、共有レイヤー（`packages/web-base`）の上に作った静的な Nuxt のシングルページアプリで、専用の Amplify アプリとデプロイ用ワークフローを持ちます。API はサイトと同じものを使います。

Find a Doc は4つのアプリからなり、それぞれ別のホストで動きます。

| アプリ | ホスト | 使う人 |
| --- | --- | --- |
| ディレクトリ（`apps/web`） | `findadoc.jp` | 誰でも。ログインはありません。 |
| 予約（`apps/book`） | `book.findadoc.jp` | 患者。ログインはありません。 |
| 管理（`apps/admin`） | `admin.findadoc.jp` | モデレーターと管理者 |
| クリニック（`apps/clinics`） | `clinics.findadoc.jp` | クリニックのオーナーとスタッフ |

## ページ

パスはサイトと同じ言語プレフィックスを使います。英語にはプレフィックスがなく、ほかの言語は `/ja-JP/manage` のように `/{locale}/…` です。言語は URL で決まるので、ブラウザの言語は読みません。

| パス | ページ |
| --- | --- |
| `/{facilityId}` | クリニックの予約ページ。問診フォーム、空き時間、アップロード、送信。クリニックサイトの id やスラッグでも開け、施設 id に置き換わります。クエリは任意で `duration`、`start`、`practitioner`、`form`、`service` です。 |
| `/manage#{token}` | 確認メールにある患者専用のリンク。受診の状態とキャンセル。トークンはフラグメントにあるので、サーバーや CDN のログに残りません。 |
| `/` | Find a Doc のトップページへ移ります。患者はクリニックのリンクから予約します。 |

アプリへのリンクは、クリニックのホスト名の予約ボタン（`{slug}.findadoc.jp/book` からここへ移ります）、ディレクトリのクリニックページの予約ボタン、予約メールの管理リンク（`apps/server/src/booking/links.ts` の `patientBookingUrl`）です。本番は `https://book.findadoc.jp`、それ以外の API は `http://localhost:3003` にリンクします。本番以外のデプロイ済み API は `BOOK_URL` に自分の予約アプリを設定します。予約 URL を作る関数は `packages/web-base/utils/booking/bookUrl.ts` にあります。

サイトの古いアドレス（すべての言語の `/book/{id}` と `/book/manage`）は、ここの同じパスへ 301 で移ります（`infra/lib/webStack.ts` の `siteRules`）。送信済みのメールのリンクもそのまま使えます。ブラウザはリダイレクトの間も管理リンクの `#token` を保ちます。古いリンクがなくなったら、#477 でこのリダイレクトを削除します。

## プレビューの制限

`CLINIC_LANDING_MODE`（`packages/web-base/utils/clinicPreview.ts`）が `preview` の間、予約ページはサイトのクリニックページと同じ Cookie の後ろにあります。`?preview=1` で `online_clinic_preview` を設定し、`?preview=0` で消します。Cookie がなければページは 404 です（`middleware/booking-preview.ts`）。管理リンクには制限がないので、患者はいつでもキャンセルできます。

Cookie は設定したホストのものです。モードが `preview` の間、サイトやクリニックのホスト名から予約アプリへのリンクには `?preview=1` が付きます。そこで制限を通った人は、ここでも通ります。ディレクトリのクリニックページは予約ボタンをブラウザでだけ表示するので、プリレンダーされた HTML には入りません。

## ブランド

クリニックページのあるクリニックは、予約ページと管理ページに自分のロゴまたはワードマークと色を出します（`layouts/default.vue`）。ロゴはサイトのファイルなので、アプリはサイトから読み込みます。クリニックを読み込むまでと、クリニックページのないクリニックでは、ヘッダーは Find a Doc のものです。フッターは「Powered by Find a Doc, Japan」と、サイトのページであるプライバシーポリシーと利用規約です。

## 言語

サイトのすべての言語に対応します。言語ファイルは `apps/book/i18n/locales/*.json` で、サイトと同じく `pnpm lint:locales` がチェックします。英語と同じままの語は `apps/book/i18n/sameAsEnglish.json` にあります。

## ローカルで動かす

予約アプリとローカル API を起動します。

```bash
pnpm dev:book
```

アプリは `http://localhost:3003` で動きます。シードのショーケースクリニック（多言語オンラインクリニック）は `http://localhost:3003/c32c316a-a368-499b-abaf-c5c973cb67e5?preview=1` で開けます。サイトへのリンクは `http://localhost:3000` に向かうので、たどるときやクリニックのホスト名の予約ボタンを試すときはサイトも起動します（`pnpm dev:web`）。ショーケースは `apps/server/docs/booking-showcase.md` にあります。

## テスト

```bash
pnpm --filter @findadoc/book test
```

`apps/book/tests/vitest/` は jsdom 上の Nuxt 環境で動きます。フォームの項目、地域の案内、通訳、日本時間、医師の選択、レイアウトのブランド、管理ページ、予約 URL を確認します。

`apps/book/tests/e2e/` の Playwright スペックは、ローカル API に対してシードのショーケースで実際の時間を予約します。Chromium だけで、スペックごとに別の曜日を使います。先にデータベースをリセットしてシードし、ローカル API を起動します。

```bash
pnpm --filter @findadoc/book test:e2e:headless
```

Playwright はアプリの `dev:e2e` スクリプトをポート 3003 で起動します。クリニックのホスト名の予約ボタンのスペックには、サイトの e2e サーバーも必要です。`E2E_SITE_URL` を設定します（CI では `http://localhost:4242`）。設定しなければ、そのスペックはスキップされます。

## セキュリティ

- すべてのページが `noindex` で、`robots.txt` はすべてを拒否し、Amplify は `X-Robots-Tag: noindex, nofollow` を送ります。
- アナリティクスを読み込まないので、Cookie のバナーはありません。Sentry はサイトと同じ設定です（`sendDefaultPii: false`）。患者の回答を URL やログに入れることはありません。
- Content-Security-Policy は `infra/lib/bookStack.ts` の `BOOK_CONTENT_SECURITY_POLICY` です。スクリプトはアプリ自身のオリジンからだけ読み込みます。ビルドはインラインスクリプトをすべてファイルに移し（`packages/web-base/nuxt/externalInlineScripts.ts`）、残っていれば失敗します。画像はアプリとサイト（ロゴ）から読み込みます。ブラウザがやり取りするのは API、Sentry、署名付きアップロードを受けるアップロード用バケットだけです。ログイン用のオリジンはありません。
- 予約は日本にいる人だけが使え、API がそれを確認します（`apps/server/src/booking/region.ts`）。ログインなしの書き込みは API がレート制限します。

## デプロイ

`.github/workflows/book.yml` は、`apps/book`、共有パッケージ、ワークスペースのファイルに触れるすべてのプルリクエストと `main` へのプッシュでアプリをビルドします。公開先は Amplify アプリ `findadoc-book` で、プッシュでは `main`、プルリクエストでは `pr-<number>` のプレビューです。プルリクエストが閉じると、`web-preview-cleanup.yml` がプレビューを削除します。

`FindadocBook` スタックは Amplify アプリとその GitHub ロールを作り、インフラのワークフローはデプロイのたびにアプリを公開します。スタックはアプリの id を SSM パラメーター `/findadoc/amplify/findadoc-book/app-id` に書きます。API スタックはデプロイ時にそれを読むので、誰も id をコピーしなくても API はアプリの `main` と `pr-<number>` のオリジンを受け付けます。

`FindadocBook` を初めてデプロイするまではロールがないので、リポジトリ変数 `BOOK_APP_DEPLOYED` が未設定の間は公開をスキップします。ビルドは実行します。デプロイ後、管理者が `BOOK_APP_DEPLOYED` を `true` にし、`main` で `book.yml` を一度実行します。

ホスティングの詳細は `infra/README.md` にあります。
