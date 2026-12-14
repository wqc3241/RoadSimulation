# 两条试验道路的取样方法

这两条路线根据用户给出的俯视截图重建。它们保留道路走向、主要路口顺序、校园与商业街的相对位置，以及快速路与桥梁的上下关系。地形、建筑外观、路侧间距和车道布置含人工近似。实地导航、道路设计和学术研究中的实景一致性验证需要另行测绘。

| 路段 | 行驶方向与覆盖范围 | 中线长度 | 代表位置，沿行驶方向计 |
| --- | --- | ---: | --- |
| Grand River Ave | 从 N Harrison Rd 向东南，经 Michigan Ave 汇入口、Abbot Rd 和 MSU 校门，至 Farm Ln 以东 | 1,794 m | 366 m 为 Hillcrest，693 m 为 Michigan Ave，853 m 为 Abbot，1,114 m 为 M.A.C.，1,472 m 为 Broad 美术馆，1,604 m 为 Farm Ln |
| US-127 | 从 I-496 分流段向北，经 Red Cedar River、E Kalamazoo St、E Michigan Ave 和 Frandor 商圈，到 M-43 以北 | 2,492 m | 530 m 跨河，947 m 跨 Kalamazoo，1,231 m 跨 Michigan，1,797 m 和 1,919 m 分别从 Saginaw 和 Grand River 桥下穿过 |

## 标定与误差

- 第一张截图宽 1,216 px。按 [MSU Landon Hall](https://liveon.msu.edu/reshall/landon) 和 [Broad Art Museum](https://museum.msu.edu/locations/msu-broad-art-museum/) 公布的经度，在当地纬度下估计东西向距离约 683 m。两处图标横坐标相差约 442 px，取 1.55 m/px。图标中心和真实入口有偏差。
- 第二张截图宽 311 px。采用密歇根州交通厅 [SPR-1728 报告](https://www.michigan.gov/mdot/-/media/Project/Websites/MDOT/Programs/Research-Administration/Final-Reports/SPR-1728-Report.pdf#page=176) 附表中 US-127 北向跨 Red Cedar 与 Kalamazoo 的两个参考点，分别为 (42.726300, −84.509658) 和 (42.729969, −84.510222)。这两点南北相差约 408 m，图上约 85 px，取 4.8 m/px。立交附近线条密集，主线与匝道的分离位置做了平滑调整。
- [东兰辛市交通研究](https://www.cityofeastlansing.com/DocumentCenter/View/1317/Traffic-Impact-Study-Final-Report-PDF#page=14) 记录了 Abbot 与 M.A.C. 路段约 32 英尺的草地中央分隔带。[2016 年研究](https://www.cityofeastlansing.com/DocumentCenter/View/5563/Updated-Report-October-2016-TIS-PDF?bidId=#page=12) 记录了 Hillcrest 和 Delta 的不同通行控制。实际道路沿途车道数会变，模型统一采用每向三车道与约 9.75 m 中央分隔带，尤其简化了 Michigan Ave 以西较窄的路段。
- [MDOT 五年计划](https://www.michigan.gov/mdot/-/media/Project/Websites/MDOT/Programs/Planning/Five-Year-Transportation-Program/2021-2025-5YTP.pdf?hash=CEE8ABBAF928220E182C381F8663B72C&rev=5f24d7c80a98491580b1bf589f195672#page=34) 中 Ingham County 的桥梁清单用于判断上下层关系。快速路按每向两条主车道建模，匝道仅作为沿线环境。图示邻近街区、停车场和支路没有完整的可驾驶路网。模型不随 [US-127 工程](https://www.michigan.gov/mdot/projects-studies/us-127-corridor-improvements) 更新。
- 纵坡为人工设计，市区和快速路最大绝对坡度约为 0.71% 和 2.74%。商铺和建筑依据道路两侧分布布置，个别建筑为提高辨识度而调整了临街距离。限速牌数值与出现位置服务于实验设计，不代表当地现行规定。

## 修改路线

编辑 [src/routes.js](src/routes.js) 中的控制点。每行依次为原图横坐标、原图纵坐标和相对高度（米）。模块以弦长作为参数拟合自然三次样条，每约 8 m 采样一次，并按三维相邻点距离累加里程。每条路线有自己的局部原点，坐标沿东、上、南三个方向为正。

输出点顺序是 `[s, x, y, z]`。里程 `s` 从本方向车行道中心线起点算起。左侧为 −1，右侧为 +1，双侧支路为 0。建筑偏移量 `offset` 为正数，表示至近侧立面的横向距离。支路夹角 `angle` 以弧度计，从行车方向右侧的法向量向前为正。对驾驶员而言，`overpass` 在头顶，`underpass` 和 `river` 在脚下。出口匝道的 `s` 指分流点，入口匝道的 `s` 指汇入点。

更换比例、路线起点或控制点时，请同步校正路口、建筑、匝道和实验刺激的里程。每次实验应保留同一版路线和实验配置。
