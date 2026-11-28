import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
import board_layout_104303 as board


class BoardTests(unittest.TestCase):
    def test_layout(self):
        self.assertEqual(board.validate()['net_connectivity'],'PASS')

    def test_factory_strip_groups(self):
        self.assertEqual(board.group('A6'),board.group('C6'))
        self.assertEqual(board.group('J24'),board.group('G24'))
        self.assertNotEqual(board.group('E6'),board.group('F6'))
        self.assertNotEqual(board.group('NT1'),board.group('PT1'))
        self.assertNotEqual(board.group('NT1'),board.group('NB1'))

    def test_external_power_on_S3_5V_group_is_rejected(self):
        with patch.object(board,'WIRES',board.WIRES+[('bad','PT1','J1',[])]):
            with self.assertRaisesRegex(AssertionError,'shorts nets'):
                board.validate()

    def test_intercolumn_short_is_rejected(self):
        # Upper column 23 = GND, 24 = +5V. Joining adjacent columns shorts power.
        with patch.object(board,'WIRES',board.WIRES+[('bad','F23','F24',[])]):
            with self.assertRaisesRegex(AssertionError,'shorts nets'):
                board.validate()

    def test_drawings_are_valid_xml(self):
        for back in [False,True]:ET.fromstring(board.draw(back))


if __name__=='__main__':unittest.main()
