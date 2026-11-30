# 慣性主軸解析ラボ Web版

`run_principal_inertia_h5_v3.m`（MATLAB版1.2.2）を基準にした、Visual3D HDF5のブラウザ内解析アプリです。MATLABはWeb版の利用には不要です。元のMATLABファイルは変更しません。

## 起動と操作

このフォルダーで `python3 -m http.server 8803 --directory web-app` を実行し、<http://localhost:8803/> を開きます。`file://` でHTMLを直接開く方法は、ES ModulesとWorkerのため利用できません。依存ライブラリは同梱しており、npm installやMATLABのインストールは不要です。静的ホスティングにも配置できます。GitHubリポジトリへの保存と、Webアプリの公開は別の作業です。

1. Visual3Dから出力した `.h5` / `.hdf5` を選びます（この版の入力上限500 MB。メモリの余裕があるPCを推奨）。
2. Inertia_TensorとCOGがそろった試行から解析対象を複数選択します。未選択試行を含む元のHDF5全体をコピーして扱います。
3. 「解析してHDF5を作成」を押します。選択した試行の一つでも失敗した場合、部分的な成果物は出力しません。
4. 完了後、「解析結果を追加したHDF5を保存」を押します。グラフの試行切り替えとCSV保存も利用できます。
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
- PRINCIPAL_INERTIA_ANALYSIS/vNNN/Trials/trial_NNN: 倍精度のCOG・主慣性モーメント・主軸・端点・品質指標。配列の次元順序はMATLAB出力と合わせています。
- ファイル名は `元の名前_principal_axes_vNNN.h5`。表示中の試行はFrame、Time_s、J1〜J3と有効・固有値接近・主軸急変フラグをCSVで保存できます。
- 元の信号は保持し、生成信号だけを更新します。解析履歴は新しい版を追加します。Versionは入力ファイル内の履歴から決め、保存先フォルダーのファイル名は参照しません。

## MATLAB版との対応・限界

固有値昇順、初期符号の最大成分正・初期右手系、以後の符号連続性、欠損後の再開、固有値相対差1%、角度変化30°、端点±0.5 mを移植。主軸用COGの座標系を自動変換しません。角運動量はRes_Coord_Systemに合うCOGを使い、必要に応じてCOG_Labを選びます。テンソル座標が空欄の場合も元コード同様に記録するので、入力の物理的な座標系一致は別途確認してください。

- 既存の生成信号は、同じ形状・数値型の場合に更新します。型・形状が異なる場合は元の未加工HDF5から実行してください。黙って別形式へ変換しません。
- 数値属性の型と一次元の単一要素形状はMATLABに合わせています。空文字列は、MATLABのNULL文字列属性と異なるHDF5表現になる場合があります。値の意味は空文字です。この違いを含め、Visual3Dによる実際の認識は未検証です。
- 固有値が一致する縮退点では主軸は一意でなく、異なる固有値ソルバー間で方向が異なり得ます。品質警告で示し、自動平滑化しません。
- WebのSourceFile属性は選択したファイル名です。ブラウザは元ファイルの絶対パスを取得しません。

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

`node tests/core.test.mjs` と `node tests/io.test.mjs`（外部npmパッケージのインストール不要、Node.js 20以上）。独立した3×3 Jacobi固有値分解、入力検査、欠損、再開、縮退、複数試行、元データ保持、座標系フォールバック、再解析時の履歴維持を確認します。

MATLAB R2024bで指定mファイルを変更せず実行し、ゴルフ8試行＋スケート10試行の出力HDF5とWeb処理の出力を独立のPython/h5pyで照合しました。結果は [MATLAB照合結果](web-app/validation.md) に記載しています。

ローカル検証用：

```sh
node tests/run-real.mjs INPUT.h5 WEB_OUTPUT.h5
python3 tests/compare_hdf5.py INPUT.h5 MATLAB_OUTPUT.h5 WEB_OUTPUT.h5
```

このPython比較にはh5pyとNumPyが必要です。`tests/run_matlab_reference.m` はMATLAB参照実行用の補助関数です。実データとローカル検証出力はGitへ追加しないでください。

HDF5読み書きは同梱のNIST h5wasm。ライセンス全文は `web-app/vendor/LICENSE.txt`。元のライブラリは変更していません。
