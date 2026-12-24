"""The plan of the room. The page reads the same file, so a wall moves in both places at once.

The side walls open outwards from the corners by `splay`, as they do in a control room, where parallel
walls would ring. What stands on a side wall is modelled in a frame of its own: x runs along the wall
to the right, y is up, z comes out of the wall, and y = 0 is still the top of the desk.
"""
import json
import os
from math import cos, pi, sin

import numpy as np

from kit import Node

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "src", "components", "world", "room.json")) as file:
    ROOM = json.load(file)

FLOOR, CEILING, SOFFIT, WALL = ROOM["floor"], ROOM["ceiling"], ROOM["soffit"], ROOM["wall"]
CORNER, SPLAY, REACH, TABLE = ROOM["corner"], ROOM["splay"], ROOM["reach"], ROOM["table"]
ALONG = ROOM["stations"]
#: Where the side walls end, behind the viewer.
FRONT = WALL + cos(SPLAY) * REACH
#: Left, right, bottom and top of the window in the middle wall.
WINDOW = (-1.080, 1.080, 0.500, 1.600)
#: The recess for the games, in the frame of its wall: half its width, its bottom and top, and how deep it goes.
RECESS = (0.900, TABLE, 1.260, 0.300)

#: Heads on the ceiling track: where each hangs, where it aims, the source it counts as, and its watts.
TRACK_Y, TRACK_Z = CEILING - 0.150, 1.500


def half(z):
    """How far the room reaches to either side at depth `z`."""
    return CORNER + (z - WALL) * sin(SPLAY) / cos(SPLAY)


def frame(side, name):
    """A frame on the side wall that belongs to `side`, for the parts of one file."""
    way = -1 if side == "music" else 1
    at = (way * (CORNER + sin(SPLAY) * ALONG[side]), 0.0, WALL + cos(SPLAY) * ALONG[side])
    return Node(name, at, (0.0, -way * (pi / 2 - SPLAY), 0.0))


def place(side, *point):
    """A point in the frame of a side wall, in the room."""
    matrix, at = frame(side, "").world()
    return tuple(at + matrix @ np.array(point))


SPOTS = [
    (-1.150, place("music", 0.000, 0.120, 0.160), "lamp", 420),
    (-0.560, (-0.200, 0.000, 0.120), "lamp", 170),
    (0.020, (0.100, FLOOR, 1.150), "lamp", 150),
    (0.580, (0.680, 0.080, -0.020), "lamp", 240),
    (1.150, place("games", 0.000, 0.480, -0.100), "games", 210),
]
