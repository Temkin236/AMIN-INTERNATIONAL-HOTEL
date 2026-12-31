# 3D pictures

The rooms and the hotel model are built and lit by these scripts with Blender's own renderer. Nothing is downloaded: every shape, fabric and view is made here.

```bash
python3.13 -m venv v && . v/bin/activate && pip install bpy==5.3.1 pillow numpy
python rooms.py suite night still 1440 36 /tmp/rooms/suite-night-still.png   # card picture
python rooms.py suite night pano 4096 18 /tmp/rooms/suite-night-pano.png     # full turn
python hotel.py 25 1000 28 /tmp/hotel                                        # 25 angles
python pack.py /tmp/rooms /tmp/hotel                                         # writes public/design
```

Rooms: `double`, `twin`, `family`, `suite`. Each full turn takes several minutes on four processor cores. `src/lib/room-design.ts` decides which design a room type gets from its beds. A layout that is not here keeps the line drawing.

These are designs, not the hotel's rooms. Keep the label on every one.
