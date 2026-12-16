"""The GPX parser's speed stream: the speed at a point, not a column of zeros.

The map screen's scrub reads this stream, so a parser that wrote 0.0 for every sample made the
screen say "0.0 km/h" for a run that moved. That was a real fault: `previous` was set to the
current point before the step was measured, so every step came out as zero.
"""

from __future__ import annotations

from app.modules.activities.parsers.gpx import parse

# Two fixes 100 m apart, 25 s between them: 4 m/s, and a third after another 50 m in 12.5 s.
GPX = b"""<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">
 <trk><name>Straight</name><type>running</type><trkseg>
  <trkpt lat="12.900000" lon="77.600000"><ele>900</ele><time>2026-12-15T06:00:00Z</time></trkpt>
  <trkpt lat="12.900899" lon="77.600000"><ele>901</ele><time>2026-12-15T06:00:25Z</time></trkpt>
  <trkpt lat="12.901349" lon="77.600000"><ele>902</ele><time>2026-12-15T06:00:37Z</time></trkpt>
 </trkseg></trk>
</gpx>
"""


def test_speed_is_measured_from_the_step_and_the_clock():
    parsed = parse(GPX)
    speed = parsed.streams["speed"]
    assert len(speed) == 3
    assert speed[0] == 0.0, "the first point has nothing before it"
    assert 3.5 < speed[1] < 4.5, speed   # 100 m in 25 s
    assert 3.9 < speed[2] < 4.4, speed   # 50 m in 12 s


def test_distance_and_time_agree_with_the_speed():
    parsed = parse(GPX)
    distance = parsed.streams["distance"]
    times = parsed.streams["time"]
    assert 99 < distance[1] < 101
    assert 149 < distance[2] < 151
    for index in range(1, 3):
        step = distance[index] - distance[index - 1]
        seconds = times[index] - times[index - 1]
        assert abs(parsed.streams["speed"][index] - step / seconds) < 0.01
