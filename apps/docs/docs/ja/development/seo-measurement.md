# 検索の効果測定

Find a Docの検索での成績は、[Google Search Console](https://search.google.com/search-console)の `https://www.findadoc.jp` のプロパティで見られます。アクセス権はメンテナーに依頼してください。書き出したデータには検索語句が含まれることがあるため、チームの外に共有しないでください。

## 検索に関わる変更を出す前に

変更の効果を測れるように、まず現状を記録します：

1. **検索パフォーマンス → 検索結果**で直近3か月を表示し、クエリとページを書き出します。
2. **インデックス作成 → ページ**で、サイト全体のインデックス登録済みの数を記録します。このレポートはパスで絞り込めないため、`/clinic/`、`/doctor/`、`/tokyo/` のそれぞれについて、**検索パフォーマンス**を**ページ → 次を含むURL**で絞り込み、表示回数のあったページの数を記録します。そのうちいくつかのページを**URL検査**で確認します。
3. **サイトマップ**で、`/sitemap.xml` の検出されたURLの数を記録します。

数値は日付とともに、その変更を出すプルリクエストかIssueに残してください。4週間後と8週間後に同じ画面で比べます。検索結果はゆっくり動くため、1週間では判断できません。

## 追跡するクエリ

**検索パフォーマンス**を次のクエリで1つずつ、または正規表現のフィルタで絞り込み、クリック数、表示回数、平均掲載順位を記録します：

- english speaking doctor tokyo
- english speaking dentist tokyo
- english speaking psychiatrist japan
- english speaking therapist tokyo
- english speaking pediatrician tokyo
- english speaking gynecologist tokyo
- english speaking dermatologist tokyo
- english speaking doctor osaka
- english speaking doctor yokohama
- english speaking doctor kyoto
- english speaking doctor fukuoka
- english speaking clinic japan
- foreign friendly clinic tokyo
- female doctor tokyo english
- chinese speaking doctor tokyo
- korean speaking doctor tokyo
- vietnamese speaking doctor japan
- japanese health insurance clinic english
- bringing medicine to japan
- 外国人対応 クリニック

新しいページが狙うクエリがあれば追加し、全員が同じものを測れるようにこの一覧を保ってください。

## サイト側の検索対策

ディレクトリのページ、ファセット、サイトマップ、hreflang、構造化データについては、リポジトリのルートにある `AGENTS.md`（Directory HTML、Search filters、Insuranceの節）に書いてあります。ページのタイトル、URL、言語を変える前に読んでください。
