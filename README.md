# 慣性主軸解析ラボ Web版

**配布用URL：[慣性主軸解析ラボを開く](https://keizoliberalartslab.github.io/A003_V3D_PrincipalAxes/)**

PC版Chrome・Edgeで利用してください。処理はブラウザ内で行い、入力HDF5をサーバーへ送信しません。

ローカル確認用URL：[http://localhost:8803/](http://localhost:8803/)（下記の手順でサーバーを起動したPCのみ）。

`run_principal_inertia_h5_v3.m`（MATLAB版1.2.2）を基準にした、Visual3D HDF5のブラウザ内解析アプリです。MATLABはWeb版の利用には不要です。元のMATLABファイルは変更しません。

## 現在のVisual3D互換性

提供データで、既存信号の更新（F）と未解析HDF5への新規作成（G）の両方について、ユーザーが読み込み・muscle描画の成功を確認済みです。標準出力は独自アーカイブを追加せず、品質情報は画面・CSVから確認します。新規文字列属性・モデル定義追記はASCII形式に対応します。検証結果は `web-app/validation.md` を参照してください。

## 起動と操作

このフォルダーで `python3 -m http.server 8803 --directory web-app` を実行し、<http://localhost:8803/> を開きます。`file://` でHTMLを直接開く方法は、ES ModulesとWorkerのため利用できません。依存ライブラリは同梱しており、npm installやMATLABのインストールは不要です。静的ホスティングにも配置できます。GitHubリポジトリへの保存と、Webアプリの公開は別の作業です。

1. Visual3Dから出力した `.h5` / `.hdf5` を選びます（この版の入力上限500 MB。メモリの余裕があるPCを推奨）。
2. Inertia_TensorとCOGがそろった試行から解析対象を複数選択します。未選択試行を含む元のHDF5全体をコピーして扱います。
3. 「解析してHDF5を作成」を押します。選択した試行の一つでも失敗した場合、部分的な成果物は出力しません。
4. 完了後、「元ファイルと同じフォルダに保存」を押し、元ファイルがあるフォルダへの読み書きを許可します。元ファイル名と内容を照合してから、そのフォルダに保存します。PC版ChromeまたはEdgeのlocalhost/HTTPS環境が必要です。グラフの試行切り替えとCSV保存も利用できます。
5. Visual3Dで出力HDF5を読み、追加信号が認識されることを確認してください。

`web-app/sample/demo.h5` は完全に架空のサンプルです。解析可能な2試行と、必要な信号がない1試行が含まれます。欠損とCOGの座標系選択も試せます。測定データは配布フォルダーに含めません。処理はローカルのWeb Worker内で行い、ファイルや解析結果をサーバーへ送信しません。

## 入力条件

- `/MOVEMENT_FILES/<試行>/DATA_TREE/LINK_MODEL_BASED/ORIGINAL/` の `Inertia_Tensor`（9成分）と `COG`（3成分）が必要です。
- `FRAME_NUMBERS/ORIGINAL/FRAMES` は1から連続する全フレーム、`TIME` は有限値かつ単調増加で、サンプリング周波数と整合する必要があります。
- 信号のOwner、Data_Rate、Point_Rate、Start_Timeを照合します。非正規化のMKS入力を前提とします。
- 元のTARGET信号から `Step_Size=5`、`Num_Elements=3` のレイアウトを確認します。
- `Model_Angular_Momentum` は任意です。同じ座標系のCOGがない場合、角運動量可視化ターゲットだけを省略し、警告を表示します。

## 出力

- TARGET/ORIGINAL: PA_COG、PA1_P/M、PA2_P/M、PA3_P/M。条件を満たす場合はANGM・COG。
- DERIVED/INERTIA_PRINCIPAL: PrincipalMoments（J1/J2/J3）。
- DERIVED/PRECESSION: Precession_Angle（歳差角、度）。条件を満たす場合のみ計算します。
- 標準出力には独自アーカイブを追加しません。品質フラグは画面・CSVで確認できます。テスト用APIの `archive:true` は独立した倍精度アーカイブ比較用です。
- 保存名は元フォルダの同じ系列（拡張子.h5/.hdf5）の最大版番号＋1です。例えば `Sample_principal_axes_v001.h5` と `..._v007.h5` があれば `..._v008.h5`。入力が `Sample.h5` の場合は `Sample_principal_axes_v001.h5` から開始し、入力が既に `_vNNN` で終わる場合はその系列名を保持します。CSVにはFrame、Time_s、J1〜J3、歳差角と品質フラグを含みます。
- 元の信号を保持して生成信号を更新します。既存の結果信号が揃う互換更新では属性・圧縮も保持します。新規信号はスカラー数値属性・C形式NULL終端文字列・gzipで作成します。保存のたびにフォルダを再走査し、既存名を避けて次の版番号を選びます。
- モデル定義に不足する場合、PA1_M→PA1_PとANGM→COGのMuscle_V3D描画定義を末尾に追加します。元の本文を保持し、同名定義は重複追加しません。

## MATLAB版との対応・限界

固有値昇順、初期符号の最大成分正・初期右手系、以後の符号連続性、欠損後の再開、固有値相対差1%、角度変化30°、端点±0.5 mを移植。主軸用COGの座標系を自動変換しません。角運動量はRes_Coord_Systemに合うCOGを使い、必要に応じてCOG_Labを選びます。テンソル座標が空欄の場合も元コード同様に記録するので、入力の物理的な座標系一致は別途確認してください。

- 既存の生成信号は、同じ形状・数値型の場合に更新します。型・形状が異なる場合は元の未加工HDF5から実行してください。黙って別形式へ変換しません。
- 新規文字列属性とモデル定義追記はASCII形式に対応します。非ASCII文字を必要とする新規書き出しは、誤変換せず中止します。提供データではVisual3D読み込みとmuscle描画を確認済みですが、全バージョン・全データでの互換性を保証するものではありません。
- 固有値が一致する縮退点では主軸は一意でなく、異なる固有値ソルバー間で方向が異なり得ます。品質警告で示し、自動平滑化しません。
- ブラウザは元ファイルの絶対パスを取得しません。テスト用アーカイブのSourceFile属性は選択したファイル名です。

## リポジトリの構成

| 場所 | 内容 |
|---|---|
| `web-app/` | ブラウザ用アプリ、計算・HDF5処理、Worker、同梱ライブラリ |
| `web-app/sample/demo.h5` | 架空データだけの動作確認用サンプル |
| `web-app/validation.md` | MATLABとの実行結果の照合報告 |
| `tests/` | 計算・HDF5出力のテストと再照合用スクリプト |
| `run_principal_inertia_h5_v3.m` | 基準となるMATLAB版（変更なし） |

既存の「MATLAB慣性主軸解析_最新版マニュアル.md」はTXT2ファイル入力方式の説明です。今回のHDF5版・Web版の操作は、このREADMEを参照してください。

## 検証

`node tests/core.test.mjs`、`node tests/io.test.mjs`、`node tests/file-save.test.mjs`（外部npmパッケージのインストール不要、Node.js 20以上）。独立した3×3 Jacobi固有値分解、入力検査、欠損、再開、縮退、複数試行、元データ保持、座標系フォールバック、再解析時の履歴維持を確認します。

MATLAB R2024bで指定mファイルを変更せず実行し、ゴルフ8試行＋スケート10試行の出力HDF5とWeb処理の出力を独立のPython/h5pyで照合しました。結果は [MATLAB照合結果](web-app/validation.md) に記載しています。

ローカル検証用：

```sh
node tests/run-real.mjs INPUT.h5 WEB_OUTPUT.h5
python3 tests/compare_hdf5.py INPUT.h5 MATLAB_OUTPUT.h5 WEB_OUTPUT.h5
```

このPython比較にはh5pyとNumPyが必要です。`tests/run_matlab_reference.m` はMATLAB参照実行用の補助関数です。実データとローカル検証出力はGitへ追加しないでください。

HDF5読み書きは同梱のNIST h5wasm。ライセンス全文は `web-app/vendor/LICENSE.txt`。元のライブラリは変更していません。

## 歳差角（Web版1.1.0）

`DERIVED/PRECESSION/Precession_Angle` を単精度・度で追加し、画面グラフとCSVに表示します。COGを頂点として、`ANGM − COG` と `PA1_P − COG` の3次元内積から `acos(dot(a,b)/(|a||b|))`（0〜180°）を求めます。保存済みfloat32 TARGET座標を用います。元のMATLAB mファイルにはこの計算はなく、提供されたMATLAB出力HDF5に記録されたVisual3Dの追加処理に合わせました。

角運動量があり、主軸と角運動量に使うCOGの座標系が一致する場合のみ計算します。条件不成立なら警告し、入力に既存の歳差角があれば保持します。標準出力ではCSVの `PrecessionValid` を参照してください。テスト用アーカイブでは `PrecessionAngle`、`Quality/PrecessionValid` を保存します。比較元に合わせ、ネイティブ信号には無効TARGETのゼロ座標から生じる角度も保存します。解析には必ずCSVの有効フラグを併用してください（ゼロ長ベクトルも無効）。グラフでは無効区間を描きません。

[Visual3D Compute_Planar_Angle](https://www.wiki.has-motion.com/doku.php?id=visual3d%3Adocumentation%3Apipeline%3Asignal_commands%3Acompute_planar_angle) の3点・3D角度の定義を参照しています。

最新版MATLAB出力との照合：10試行・3,000フレーム中2,981フレームは保存値が完全一致、最大差0.0000152587890625°（単精度丸めの範囲）。主慣性モーメント・全主軸端点・ANGM・COGの保存値は全フレームで完全一致しました。比較は `python tests/compare_precession.py MATLAB.h5 WEB.h5` で再実行できます。測定ファイルはリポジトリに含めません。


2026-11-30に、提供データで既存信号更新（確認用F）と未解析入力からの新規信号作成（確認用G）の両方について、ユーザーがVisual3Dの読み込み・muscle描画を確認しました。元のモデル本文を保持し、元の5,196データセットと既存属性（モデル本文への描画定義追記を除く）が保たれることも確認済みです。

## 同じフォルダへの保存（Web版1.2.0）

通常のファイル入力は元の絶対パスをブラウザへ渡しません。そのため初回保存時は元フォルダをユーザーが指定します。違うフォルダや同名の別内容ファイルは拒否し、通常のダウンロード先へ自動的に切り替えません。指定したフォルダは同じ入力を扱う間だけ保持し、入力変更や保存失敗後は再指定します。再保存時も元ファイルの内容とフォルダ一覧を再確認します。v999の次はv1000となり、3桁以上に対応します。別アプリによる同時書き込みは排他的に制御できないため、同じ系列への同時保存は避けてください。

[ChromeのFile System Access API](https://developer.chrome.com/docs/capabilities/web-apis/file-system-access) を利用します。アクセス非対応のブラウザでは案内を表示し、保存を行いません。入力・出力データは外部へ送信しません。

一時フォルダを使う実ファイルI/Oのテストで、最大番号＋1、複数回保存、v999超え、既存ファイル保持、別内容の入力拒否を確認しています。ブラウザでは解析完了・保存ボタン・フォルダ選択の起動まで確認しました。OSのフォルダ許可から保存完了までの実機確認は未完了です。

## 公開版の更新

GitHub Actionsの `.github/workflows/pages.yml` が `web-app/` だけをGitHub Pagesへ公開します。mainへのWebアプリ変更のプッシュで更新します。実測データ・ローカル検証出力は公開しません。配布するHDF5は架空データの `web-app/sample/demo.h5` のみです。
