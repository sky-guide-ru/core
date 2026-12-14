# ASTER 04R · Шаблоны буров

[Внешний вид игры и паспорт стиля](../) · [Сравнение всех ступеней](lineup.png)

Скачай нужный файл через **Download raw file** на GitHub. Открой его в Blockbench через **File → Open Model**. Формат Free, текстура встроена. Сохрани копию под новым именем перед правками.

![Titanium Drill DR-X655 сбоку](side.png)

## Модели

### Mithril

- [Mithril Drill SX-R226](01-Mithril-Drill-SX-R226.bbmodel)
- [Mithril Drill SX-R326](02-Mithril-Drill-SX-R326.bbmodel)

### Gemstone

- [Ruby Drill TX-15](03-Ruby-Drill-TX-15.bbmodel)
- [Gemstone Drill LT-522](04-Gemstone-Drill-LT-522.bbmodel)
- [Topaz Drill KGR-12](05-Topaz-Drill-KGR-12.bbmodel)
- [Jasper Drill X](06-Jasper-Drill-X.bbmodel)

### Titanium → Divan’s

- [Titanium Drill DR-X355](07-Titanium-Drill-DR-X355.bbmodel)
- [Titanium Drill DR-X455](08-Titanium-Drill-DR-X455.bbmodel)
- [Titanium Drill DR-X555](09-Titanium-Drill-DR-X555.bbmodel)
- [Titanium Drill DR-X655](10-Titanium-Drill-DR-X655.bbmodel)
- [Divan's Drill](11-Divans-Drill.bbmodel)

## Как собрать вариант

В дереве модели выключи видимость прежней группы и включи одну другую с тем же префиксом. Чтобы посмотреть базовый корпус, скрой все группы Engine, Tank и Module. Камни переключаются отдельно.

| Группа | Что меняет |
|---|---|
| Engine | Двигатель сверху. Пять вариантов от парных цилиндров до янтарного сердечника. |
| Tank | Бак снизу. Четыре варианта от короткого резервуара до двойного баллона. |
| Module | Боковая кассета. Пять вариантов Goblin Omelette, двухконтурный Tungsten Regulator или звезда Starfall Seasoning. |
| Gem | Отдельная вставка. Набор зависит от модели. |
| Rotor и Orbit | Шнек и кольцо. При правке сохрани ось вращения. |

![Сменные детали крупным планом](parts.png)

Во вкладке Animate выбери `drill.use` для трёхсекундного цикла с разгоном и остановкой или `drill.spin` для непрерывного вращения.

## Проверка ракурса

Примеры из локальной мастерской. Левая рука показана зеркально. Эти ракурсы не задают положение предмета в клиенте игры.

| Правая рука | Левая рука |
|---|---|
| ![Правая рука](right.png) | ![Левая рука](left.png) |
