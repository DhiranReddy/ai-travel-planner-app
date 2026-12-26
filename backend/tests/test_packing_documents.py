from backend.routers.packing_list import generate_smart_packing_list


def _items(international):
    return {i["item"] for i in generate_smart_packing_list(["Munnar"], 3, international=international)}


def test_passport_and_adapter_only_for_trips_abroad():
    assert {"Passport", "Universal adapter"} <= _items(True)
    home = _items(False)
    assert "Government photo ID" in home and "Passport" not in home and "Universal adapter" not in home
    unknown = _items(None)
    assert "Photo ID or passport" in unknown and "Universal adapter" not in unknown
