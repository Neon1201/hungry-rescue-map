# Hungry Rescue 构建说明

本文档记录 Hungry Rescue 当前版本的完整构建逻辑：设计目标、UI 结构、数据来源、Google 数据处理方式、API 代理、预测模型、地图路线、天气日夜状态，以及主要文件职责。

最后更新：2026-05-29

## 1. 项目目标

Hungry Rescue 是一个餐厅忙碌程度可视化网站。用户选择或点击一个送餐/取餐地点后，系统展示附近或全图餐厅，并预测：

- 当前下单大概要等多久。
- 前面预计有多少订单。
- 当前餐厅属于 Low / Medium / High 哪种忙碌等级。
- 选择餐厅后，从当前位置到餐厅的路线和交通 ETA。

这个项目里有两类数据：

- 真实地点数据：餐厅名称、位置、Google place id、Google 评分、评分数量、Google Maps 链接。
- 预测数据：前方订单数、等待时间、忙碌等级、推荐下单时间。

Google Maps Platform 能提供真实地点、评分、路线和交通感知时长，但不能提供实时餐厅订单队列。因此 `orders ahead` 和 `wait` 仍然是模型预测，不是 Google 直接返回的实时排队数据。

## 2. 技术栈

- Vite 8
- React 19
- TypeScript 5
- Tailwind CSS 4
- MapLibre GL 5
- TomTom Map Maker style / TomTom Routing fallback
- Google Places API New
- Google Routes API
- Open-Meteo weather API
- Vercel-compatible API handlers in `api/`

本地启动：

```bash
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

生产构建：

```bash
npm run build
```

## 3. 当前文件结构

核心文件：

- `src/App.tsx`
  - 主状态管理。
  - 餐厅数据加载。
  - live clock、weather、daypart。
  - 筛选、搜索、排序。
  - 当前选中餐厅和路线状态。

- `src/components/MapView.tsx`
  - MapLibre 初始化。
  - TomTom style 加载和 sanitization。
  - 2D / 3D 切换。
  - 餐厅点、3D 柱子、路线线段、当前位置圆圈。
  - 地图点击定位。

- `src/components/RestaurantSheet.tsx`
  - 左侧餐厅列表 card。
  - 每张卡展示名称、品类、距离、订单、等待、评分。
  - 卡片颜色跟 Low / Medium / High 变化。

- `src/components/RestaurantDetailPanel.tsx`
  - 右侧选中餐厅详情面板。
  - 展示 wait、orders ahead、Google rating、busy level、route ETA、recommended dishes、prediction factors。

- `src/components/WeatherOverlay.tsx`
  - 地图上方天气/日夜视觉层。

- `src/services/restaurantService.ts`
  - 统一餐厅数据入口。
  - 优先读取 Auckland Google enriched 本地库。
  - 必要时调用 live Google Places。
  - Google 不可用时，Auckland 可以 fallback synthetic 数据。

- `src/services/aucklandSyntheticRestaurantService.ts`
  - 读取 Auckland CSV。
  - 把 CSV 行转换成 `Restaurant`。
  - 处理 Google enriched cache 和 synthetic fallback。

- `src/services/predictionService.ts`
  - 规则型订单/等待预测模型。

- `src/services/routingService.ts`
  - Google Routes 优先。
  - TomTom Routing fallback。

- `src/services/weatherService.ts`
  - Open-Meteo 当前天气、天气 code、sunrise/sunset。

- `scripts/enrich-auckland-restaurants-from-google.mjs`
  - 一次性 Google 数据抓取脚本。
  - 读取 synthetic CSV，按坐标匹配真实 Google 餐厅，输出 enriched CSV。

## 4. UI 设计逻辑

### 4.1 页面布局

当前布局围绕地图展开：

- 左侧是控制面板和餐厅列表。
- 中间是地图。
- 选中餐厅后，左侧面板自动缩成贴边 rail。
- 右侧弹出餐厅详情面板。
- 这样选中餐厅后，地图上的柱子和路线仍然可见，不被左侧大面板挡住。

左侧折叠 rail 的设计意图：

- 保留同学做的 filter / panel 贡献，不删除主体结构。
- 选中餐厅时把它缩成浏览器标签页式的纵向标签。
- logo、Speed、Rated、Cuisine、Range、Labels 都贴在最左边。
- 用户点击 logo 可以展开回完整列表，但不会取消当前选中的餐厅。
- 用户点击折叠 rail 上的 `Rated`、`Speed`、`Cuisine`、`Range`，会切换对应模式并展开左侧列表。
- 用户点击折叠 rail 上的 `All / L / M / H`，会切换忙碌等级筛选并展开左侧列表。
- 真正的 reset 只绑定在右侧详情面板的 `x` 上。点击 `x` 后才清除 selected restaurant、路线和详情面板。

这样做的原因是：左侧 rail 是导航和筛选入口，不应该承担取消选择的职责。否则用户只是想切换 2D/3D、查看筛选或展开列表时，地图上的选中餐厅和路线会突然消失。

### 4.2 品牌视觉

主品牌基调：

- 红：logo 和重点行动色。
- 黑：主文字、选中前的强对比 UI。
- 白：面板、卡片、标签底色。

餐厅 busy level 的功能色：

- Low：蓝色 `#1F6EF2`
- Medium：黄色 `#FFD436` / 卡片强调用较深黄 `#F2B800`
- High：红色 `#F54800`

后期调整后，不再用 cuisine 颜色作为主要 UI 色，因为菜系太多时颜色容易重复、不清楚。现在颜色主要表达忙碌程度，而不是菜系。

### 4.3 餐厅卡片

列表 card 保留最重要的信息：

- 餐厅名
- 菜系/类型
- 距离
- 预计前方订单数
- 预计等待时间
- Google 或 Synthetic 评分

卡片左边线、餐厅名、category dot、orders icon、wait icon、rating icon、评分数字都会根据 Low / Medium / High 变色。

这样用户扫列表时，不用读很多文字，也能看到：

- 蓝色：相对快。
- 黄色：中等。
- 红色：非常忙。

### 4.4 详情面板

详情面板放在右侧，是因为之前浮在地图上会挡路线和柱子。右侧 panel 更稳定，也更适合展示较多信息。

详情内容包括：

- 餐厅名称
- 品类和距离
- Wait
- Orders ahead
- Google rating / rating count
- Busy level
- Predicted demand
- Route ETA
- Recommended dishes
- Why this prediction

详情面板的强调色也跟当前餐厅 busy level 变化。

### 4.5 筛选和排序

顶部标签：

- `Top Rated`
  - 放在第一个。
  - 默认使用 Nearby 范围。
  - 按 Google rating 降序排序，再按等待时间排序。

- `Speed`
  - 按等待时间排序。
  - 可以筛选 All / Low / Medium / High。

- `Cuisine`
  - 按国籍/区域重新归类，例如 Chinese、Japanese、Indian、Thai、Korean、Italian、American、Other。
  - 支持选择某一类 cuisine。

- `Range`
  - `Nearby`：当前位置可配送/附近的餐厅。
  - `Full map`：Auckland 本地库中的全部餐厅。
  - Full map 下同样可以使用 All / Low / Medium / High。

搜索框：

- 搜索餐厅名。
- 搜索菜品种类。
- 搜索 cuisine/category。
- 搜索推荐菜名。
- 使用 partial match。

Labels 开关：

- 可以隐藏地图上的餐厅名称和订单数字。
- 3D 模式下默认只看柱子更清楚。

## 5. 地图设计逻辑

### 5.1 2D 模式

2D 模式使用简单圆点：

- 每个餐厅只有一个纯色点。
- 没有白色描边。
- 点重叠就直接重叠，不做偏移。
- 颜色代表 Low / Medium / High。

这样避免之前出现两个点叠在一起、白圈过多、视觉很乱的问题。

选中状态：

- 普通餐厅点没有描边。
- 被选中的餐厅点有 `3px` 白色描边和投影。
- 2D 选中点和 3D 选中柱子绑定同一个 `selectedRestaurantId`。
- 从 3D 切回 2D 时，选中点必须仍然保持选中态。

### 5.2 3D 模式

3D 模式使用 MapLibre `fill-extrusion`：

- 每家餐厅生成一个圆形 footprint polygon。
- 用 `fill-extrusion-height` 生成柱子。
- 柱子高度来自预测订单量。
- 颜色来自 Low / Medium / High。
- 3D 模式隐藏 2D DOM marker、名字、订单数字，避免和柱子重复。

柱子高度逻辑：

- 先取 `ordersAheadRange` 的 midpoint。
- 通过 `towerHeightMeters()` 映射到米制高度。
- 订单越多，柱子越高。

选中餐厅时：

- 选中的柱子本体变成绿色。
- 选中的柱子 footprint 放大约 15%。
- 选中的柱子外侧有 2px 左右的深绿色 extrusion stroke。
- 其他柱子降低 opacity。
- 选中餐厅右侧显示 detail panel。
- 不使用黄色或绿色底座光圈表达选中状态，因为底座光圈容易被误认为定位范围或路线状态。

2D / 3D 状态绑定：

- `selectedRestaurantId` 是唯一的选中状态来源。
- 2D 点、3D 柱子、右侧详情面板、路线请求都读取同一个 selected restaurant。
- 切换 2D / 3D 时不会 reset selected restaurant。
- 控制按钮会阻止事件冒泡，避免点击 2D / 3D 按钮被地图误判成点击新定位点。

### 5.3 路线逻辑

路线只在同时满足以下条件时出现：

- 有 delivery/current location。
- 有 selected restaurant。

点击新地点时：

- 清除旧路线状态。
- 保留或更新选择后重新请求路线。
- 不保留旧路线残影。

路线画法：

- 使用真实 route polyline。
- 路线图层放在餐厅柱子下方，避免绿色路线覆盖 3D 柱子。
- 定位点到 route polyline 起点之间，用灰色虚线连接。
- route polyline 终点到餐厅坐标之间，也用灰色虚线连接。
- 灰色虚线表示“从实际点接入道路”，不代表交通拥堵等级。
- 颜色按 traffic delay 判断：
  - light：绿色
  - moderate：橙色
  - heavy：红色

路线状态原则：

- 主路线只显示当前位置到当前选中餐厅的一条路线。
- 不显示整张地图的全局道路拥堵。
- 更换定位点后，旧路线会清除并重新按当前 selected restaurant 请求路线。
- 点击右侧详情面板的 `x` 才会清空 selected restaurant 和路线。

## 6. 天气和日夜逻辑

天气数据来自 Open-Meteo：

- `temperature_2m`
- `weather_code`
- `daily.sunrise`
- `daily.sunset`
- `timezone=auto`

App 每 10 分钟刷新天气，并在地点变化时刷新。

日夜判断：

- 如果 Open-Meteo 返回 sunrise/sunset，则优先使用真实日出日落时间。
- 当前时间在 sunrise 到 sunset 之间：Day。
- sunset 后约 2 小时：Evening。
- 其余：Night。
- 如果 sunrise/sunset 不可用，则 fallback 到固定小时规则。

天气视觉层：

- `WeatherOverlay` 是 pointer-events disabled，不影响地图操作。
- 雨天/雷暴显示雨线、雨滴、云层和闪电。
- 晴天不再放大面积太阳遮挡地图；天气和温度主要放在左侧 header 小块。

## 7. 数据来源

### 7.1 Google Places

用途：

- 真实餐厅名。
- Google place id。
- Google rating。
- user rating count。
- Google primary type。
- Google Maps URI。
- 经纬度。

Live endpoint：

- Frontend: `src/services/restaurantService.ts`
- Proxy: `api/google/places/search.js`
- Upstream: `https://places.googleapis.com/v1/places:searchText`

请求字段使用 field mask：

```text
places.id
places.displayName
places.location
places.primaryTypeDisplayName
places.primaryType
places.rating
places.userRatingCount
places.googleMapsUri
```

这样减少返回体积，也避免拉取不需要或成本更高的字段。

### 7.2 Auckland Google enriched CSV

当前文件：

- `public/data/auckland-restaurants-google-enriched.csv`
- 当前约 1106 条 Google matched 餐厅数据。

原始 fallback 文件：

- `public/data/auckland-restaurants-synthetic.csv`
- 当前约 1696 条 synthetic rows。

App 在 Auckland 范围内优先读取 Google enriched CSV，这是为了：

- 避免每次刷新页面都重复调用 Google Places。
- 降低 API 成本。
- 保持展示的餐厅名称、评分、坐标来自 Google。
- 即使开发时 Google key 暂时不可用，仍然能展示真实 Google 匹配过的 Auckland 本地库。

### 7.3 Synthetic dataset

Synthetic 数据用于：

- 订单历史模拟。
- 月订单量。
- 平台订单量。
- delivery radius。
- segment / subregion。
- Google enrichment 之前的 fallback。

它不再作为正常真实餐厅名称的主要来源。只有当 Google enriched cache 不存在、live Google 不可用，并且地点在 Auckland 时，才会作为明确标注的 fallback。

### 7.4 Google Routes

用途：

- 选中餐厅后的交通感知路线。
- route polyline。
- distance。
- duration。
- staticDuration。

Frontend:

- `src/services/routingService.ts`

Proxy:

- `api/google/routes/compute-route.js`

Upstream:

- `https://routes.googleapis.com/directions/v2:computeRoutes`

请求参数：

- `travelMode: DRIVE`
- `routingPreference: TRAFFIC_AWARE`
- `polylineQuality: HIGH_QUALITY`
- `units: METRIC`

返回后计算：

- `durationMinutes`
- `trafficDelayMinutes = duration - staticDuration`
- `trafficStatus`

如果 Google Routes 失败，则 fallback 到 TomTom Routing。

### 7.5 TomTom

TomTom 当前用途：

- MapLibre 地图 style。
- Google Routes 失败时的 route fallback。
- 旧的 traffic/search proxy 仍保留，但当前主流程不再用全局交通流铺满地图。

项目不显示整张地图的全部道路拥堵情况。只在选中餐厅后显示当前位置到该餐厅的一条路线。

### 7.6 Open-Meteo

用途：

- 当前温度。
- 当前天气 code。
- 日出/日落。
- 地图天气视觉效果。
- 预测模型中的 weather demand factor。

Open-Meteo 不需要 API key。

## 8. 昨天的数据处理方式

昨天的数据处理目标是：把原本 synthetic CSV 里重复、虚构或不准确的餐厅名，尽量替换成 Google Maps 上真实存在的 Auckland 餐厅。

脚本：

```bash
npm run enrich:auckland:google
```

实际执行脚本：

```text
scripts/enrich-auckland-restaurants-from-google.mjs
```

默认输入：

```text
public/data/auckland-restaurants-synthetic.csv
```

默认输出：

```text
public/data/auckland-restaurants-google-enriched.csv
```

处理步骤：

1. 读取 `.env.local` 或 `.env`。
2. 从以下变量里找 Google key：
   - `VITE_GOOGLE_MAPS_API_KEY`
   - `GOOGLE_MAPS_API_KEY`
   - `GOOGLE_API_KEY`
3. 读取 synthetic CSV。
4. 为每一行生成 deterministic coordinate：
   - 如果 CSV 有 Latitude / Longitude，直接用。
   - 如果没有，用 subregion center 加 hash offset 生成稳定坐标。
5. 根据 CuisineType 生成 Google 搜索词：
   - Burgers -> `burger restaurant`
   - Chicken Dishes -> `chicken restaurant`
   - Chinese -> `chinese restaurant`
   - Indian -> `indian restaurant`
   - Japanese -> `japanese restaurant`
   - Kebabs/Mediterranean -> `kebab mediterranean restaurant`
   - Pizza -> `pizza restaurant`
   - Thai -> `thai restaurant`
6. 先调用 Google Places Text Search：
   - `places:searchText`
   - `includedType: restaurant`
   - `locationBias.circle.center`
   - 默认半径 2500m。
7. 如果 Text Search 没结果，再调用 Nearby Search：
   - `places:searchNearby`
   - `includedTypes: ["restaurant"]`
   - `rankPreference: DISTANCE`
8. 对返回结果做筛选：
   - 必须有 place id。
   - 必须有 displayName。
   - 必须有 location。
   - 已经用过的 place id 不再重复使用。
9. 在候选里选择距离 synthetic coordinate 最近的 Google place。
10. 写入 Google 字段：
   - `GooglePlaceID`
   - `GoogleRestaurantName`
   - `GooglePrimaryType`
   - `GoogleRating`
   - `GoogleUserRatingCount`
   - `GoogleLookupDistanceMeters`
   - `GoogleMapsUri`
   - `GoogleLookupStatus`
   - `GoogleLookupUpdatedAt`
11. 把 `RestaurantName` 更新成 Google display name。
12. 输出时只保留 `GoogleLookupStatus === "GOOGLE_MATCHED"` 的 rows。

为什么只抓一次并存本地：

- Google Places 按请求计费。
- 餐厅名称、评分、坐标不需要每次打开页面都重新抓。
- 本地 CSV 能让 demo 更稳定。
- 之后如果要刷新数据，可以重新跑 enrichment 脚本。

注意：

- API key 不应该写进文档或提交到 git。
- Google key 需要启用 Places API New。
- 如果遇到 `API_KEY_SERVICE_BLOCKED`，通常是 key restriction 没允许对应 API。
- 如果遇到 `GOOGLE_MAPS_API_KEY_MISSING`，是本地环境变量没被 dev server 或脚本读到。

## 9. 餐厅数据加载顺序

当前 `fetchNearbyRestaurants()` 的策略：

1. 如果地点在 Auckland：
   - 先读取 `auckland-restaurants-google-enriched.csv`。
   - 如果有 Google matched rows，直接返回 `provider: "google-cache"`。
2. 如果没有可用 cache：
   - 调用 live Google Places。
3. 如果 live Google 失败：
   - Auckland 内 fallback 到 synthetic dataset。
   - 非 Auckland 不静默显示 synthetic。
4. 如果设置 `VITE_ENABLE_DEMO_RESTAURANTS=true`：
   - 才允许 demo fallback。

这个策略是“真实 Google 数据优先，但 Auckland 用本地 Google cache 降成本”。它不是实时订单系统，而是真实地点库 + 实时天气/时间 + 预测模型。

## 10. 预测模型

实现文件：

```text
src/services/predictionService.ts
```

模型是 deterministic rule-based，不是机器学习模型。输入信号：

- 当前时间。
- 星期/周末。
- 餐点高峰。
- 天气。
- Google rating。
- synthetic/monthly historical order volume。
- delivery platform orders。
- delivery radius。
- restaurant segment。
- 地理位置距离。
- stable noise。
- 选中路线交通影响。

### 10.1 Demand score

基础分：

```text
BASE_DEMAND_SCORE = 35
```

再叠加：

- meal peak score
- holiday score
- weather score
- rating score
- historical order score
- location score
- category profile score
- stable noise

最后 clamp 到 0-100。

### 10.2 Orders ahead

订单队列来自：

- historical baseline orders
- demand score
- per-restaurant hash noise

输出：

```ts
ordersAheadRange: [min, max]
```

UI 显示 midpoint。

### 10.3 Wait time

等待时间来自：

- orders ahead
- minutes per order
- traffic wait adjustment

输出：

```ts
waitTimeRange: [min, max]
```

当前最大等待时间上限已从 55 放宽到 80，因为 High 的新规则需要判断 `wait > 55`。

### 10.4 Low / Medium / High

当前最终分级在 `src/App.tsx` 里做了一层相对校准：

- 先对当前结果按 `wait midpoint + orders midpoint * 1.8` 排序。
- 最快前 20% 标为 Low。
- 最慢后 20% 只有同时满足：
  - `wait max > 55`
  - `orders midpoint > 20`
  才标为 High。
- 其余标为 Medium。

这样能避免所有餐厅都挤在 Medium，也能让 Low/High 更符合“相对选择”的感觉。

### 10.5 三色规则

最终颜色是硬三色：

- Low -> 蓝
- Medium -> 黄
- High -> 红

地图柱子、2D 点、列表 card、详情 panel 都使用同一 busy level。

## 11. API 设计

### 11.1 Google Places proxy

File:

```text
api/google/places/search.js
```

Frontend 不直接把 Google key 暴露给 request 逻辑，而是请求本地 API handler。handler 从环境变量读取 key，然后转发到 Google。

请求方法：

```text
POST /api/google/places/search
```

上游：

```text
POST https://places.googleapis.com/v1/places:searchText
```

错误处理：

- 如果 key 缺失，返回 `FAILED_PRECONDITION`。
- 如果 Google 返回错误，直接透传上游 error body。
- App 会显示 `Google Places unavailable · <reason>`。

### 11.2 Google Routes proxy

File:

```text
api/google/routes/compute-route.js
```

请求方法：

```text
POST /api/google/routes/compute-route
```

上游：

```text
POST https://routes.googleapis.com/directions/v2:computeRoutes
```

Field mask：

```text
routes.distanceMeters
routes.duration
routes.staticDuration
routes.polyline.encodedPolyline
```

### 11.3 TomTom fallback APIs

保留：

- `api/tomtom/routing/calculate-route.js`
- `api/tomtom/search/fuzzy.js`
- `api/tomtom/traffic/flow-segment.js`

当前主要使用 routing fallback。全图交通 flow 不再作为主显示，因为产品要求只显示选中地点到选中餐厅的路线。

### 11.4 Open-Meteo proxy

File:

```text
api/open-meteo/forecast.js
```

用途：

- 转发当前天气和 sunrise/sunset 请求。
- Open-Meteo 不需要 key。

## 12. 状态流

App 的主要状态：

- `center`
  - 当前 delivery/current location。

- `restaurants`
  - 从 Google cache / live Google / synthetic 读取的原始餐厅。

- `restaurantsWithPrediction`
  - 原始餐厅 + prediction。

- `restaurantDataStatus`
  - loading / ready / error。

- `restaurantDataProvider`
  - google / google-cache / demo / auckland-synthetic / null。

- `weather`
  - Open-Meteo snapshot。

- `currentTime`
  - 每分钟更新一次。

- `daypart`
  - day / evening / night。

- `selectedRestaurantId`
  - 当前选中餐厅。
  - 这是 2D 点、3D 柱、详情面板和路线请求共同使用的唯一选中来源。

- `isRestaurantPanelCollapsed`
  - 控制左侧面板是否缩成贴边 rail。
  - 和 `selectedRestaurantId` 分离，避免“展开左侧面板”误清除餐厅选择。

- `routeSummary`
  - 当前路线 polyline、distance、duration、traffic delay。
  - MapView 会基于 `routeSummary.coordinates` 绘制真实道路路线。
  - 同时额外绘制两段灰色虚线 connector：定位点到路线起点、路线终点到餐厅点。

- `resultMode`
  - rated / fastest / cuisine / range。

- `busynessFilter`
  - all / low / medium / high。

- `rangeFilter`
  - nearby / all。

- `showMapLabels`
  - 是否显示地图名称和订单数字。

重置规则：

- 只有 `RestaurantDetailPanel` 的 `x` 调用 `handleRestaurantSelection(null)`。
- 左侧 rail 的 logo 和标签只负责展开/切换，不负责 reset。
- 这样可以保持 selected restaurant 在 filter、panel、2D/3D mode 切换之间稳定存在。

## 13. 当前限制

### Google 数据限制

Google 可以提供：

- 地点名称
- 经纬度
- 评分
- 评分数量
- Google Maps URI
- 路线和 traffic-aware duration

Google 不提供：

- 实时订单队列
- Uber Eats / DoorDash 当前订单数
- 餐厅厨房实时备餐速度
- 当前店内排队人数

所以订单和等待时间必须预测。

### 本地 Google cache 限制

Auckland Google cache 是一次性抓取结果：

- 不是每分钟 live refresh。
- 评分可能随时间变化。
- 餐厅开关店可能变化。

如果需要更新，可以重新跑：

```bash
npm run enrich:auckland:google
```

建议先小样本测试：

```bash
npm run enrich:auckland:google -- --limit 1 --output /private/tmp/auckland-google-test.csv
npm run enrich:auckland:google -- --limit 50 --output /private/tmp/auckland-google-sample.csv
```

确认没有 API restriction / billing 问题后再跑全量。

### Prediction 限制

当前模型是规则型：

- 好处：透明、稳定、容易解释。
- 限制：没有真实用户等待反馈校准。

未来如果有真实用户报告，可以把用户反馈加入历史误差校准。

## 14. 测试和验证

当前主要验证方式：

```bash
npm run build
```

浏览器人工验证：

- 地图能加载。
- Auckland 初始地点正确。
- 左侧列表显示 Google cached local library。
- Card 颜色跟 Low / Medium / High 变化。
- 2D 模式每个餐厅只有一个点。
- 2D 模式选中餐厅有白色描边和投影。
- 3D 模式只显示柱子，不显示 2D 点和标签。
- 3D 模式选中的是柱子本体，不是底座光圈。
- 从 3D 切 2D、再从 2D 切 3D，选中餐厅状态不丢失。
- `Top Rated` 在第一个标签。
- `Top Rated` 默认 Nearby。
- `Range -> Full map` 可以配合 All / Low / Medium / High。
- 选中餐厅后左侧自动缩成 rail。
- 点击左侧 rail 的 `Rated / Speed / Cuisine / Range` 会切换模式并展开左侧面板。
- 点击左侧 rail 的 `All / L / M / H` 会切换 busy filter 并展开左侧面板。
- 点击左侧 rail 的 logo 只展开面板，不清空选中餐厅。
- 点击右侧详情面板 `x` 才 reset 选中餐厅、路线和详情。
- 选中餐厅后路线从当前位置到餐厅。
- 路线两端有灰色虚线 connector，分别连接定位点和餐厅点。
- 更换地点后旧路线不会残留。
- Weather / temperature / daypart 会显示和刷新。

## 15. 后续可以继续优化的方向

- 给 Google cache 加 `last refreshed` 元数据，显示缓存生成日期。
- 增加 refresh button，让用户主动重新拉 live Google Places。
- 把 prediction model 参数写进单独 JSON，方便调参。
- 加 Playwright 自动截图测试：
  - 2D dots。
  - 3D towers。
  - selected route。
  - left collapsed rail。
  - right detail panel。
- 加用户反馈入口：
  - “实际等了多少分钟”
  - “前面实际有多少单”
  - 用反馈校准模型。
