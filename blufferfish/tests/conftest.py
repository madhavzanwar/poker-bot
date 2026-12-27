import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent))


def pytest_addoption(parser):
    parser.addoption("--mine", action="store_true", help="test the files in core/ even while READY is False")


def pytest_configure(config):
    config.addinivalue_line("markers", "slow: takes a minute or more")
