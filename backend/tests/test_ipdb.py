import gzip

import pytest

from netlens.ipdb import BackgroundIpDb, IpOwner, IpOwnerDb, download, pretty_org

SAMPLE = [
    "1.0.0.0\t1.0.0.255\t13335\tUS\tCLOUDFLARENET\n",
    "1.0.1.0\t1.0.3.255\t0\tNone\tNot routed\n",
    "142.250.0.0\t142.251.255.255\t15169\tUS\tGOOGLE\n",
    "177.0.0.0\t177.0.255.255\t28573\tBR\tClaro NXT Telecomunicacoes Ltda\n",
    "2a03:2880::\t2a03:2880:ffff:ffff:ffff:ffff:ffff:ffff\t32934\tUS\tFACEBOOK\n",
    "linha quebrada\n",
    "x.x.x.x\t1.1.1.1\t1\tUS\tINVALIDO\n",
]


def write_gz(path, lines):
    with gzip.open(path, "wt", encoding="utf-8") as f:
        f.writelines(lines)
    return path


def test_lookup_ipv4_ipv6_and_misses():
    db = IpOwnerDb(SAMPLE)

    assert db.lookup("142.250.79.46") == IpOwner(15169, "US", "GOOGLE")
    assert db.lookup("1.0.0.0").org == "CLOUDFLARENET"
    assert db.lookup("1.0.0.255").org == "CLOUDFLARENET"
    assert db.lookup("2a03:2880:f337:120::1").org == "FACEBOOK"
    assert db.lookup("177.0.10.1").country == "BR"


def test_unrouted_unknown_and_invalid_ips_return_none():
    db = IpOwnerDb(SAMPLE)

    assert db.lookup("1.0.2.1") is None  # "Not routed"
    assert db.lookup("9.9.9.9") is None  # outside the ranges
    assert db.lookup("0.0.0.1") is None  # before the first range
    assert db.lookup("not-an-ip") is None
    assert len(db) == 4  # broken lines and "Not routed" are ignored


def test_lines_in_any_order_are_sorted():
    db = IpOwnerDb(list(reversed(SAMPLE)))
    assert db.lookup("1.0.0.10").org == "CLOUDFLARENET"


def test_load_from_gzip(tmp_path):
    db = IpOwnerDb.load(write_gz(tmp_path / "db.tsv.gz", SAMPLE))
    assert db.lookup("142.250.79.46").asn == 15169


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("GTELECOM-AS-AP Gtelecom Pty Ltd", "Gtelecom Pty Ltd"),
        ("HETZNER-AS", "Hetzner"),
        ("AKAMAI-ASN1", "Akamai"),
        ("AMAZON-02", "Amazon"),
        ("CLOUDFLARENET", "Cloudflarenet"),
        ("Claro NXT Telecomunicacoes Ltda", "Claro NXT Telecomunicacoes Ltda"),
        ("TIM SA", "Tim Sa"),
    ],
)
def test_pretty_org(raw, expected):
    assert pretty_org(raw) == expected


def test_background_db_ready(tmp_path):
    bg = BackgroundIpDb(write_gz(tmp_path / "db.tsv.gz", SAMPLE))
    bg.wait(5)
    assert bg.status == "ready"
    assert bg.lookup("142.250.79.46").org == "GOOGLE"


def test_background_db_missing_file(tmp_path):
    bg = BackgroundIpDb(tmp_path / "does-not-exist.tsv.gz")
    bg.wait(5)
    assert bg.status == "missing"
    assert bg.lookup("142.250.79.46") is None


def test_background_db_corrupt_file(tmp_path):
    corrupt = tmp_path / "db.tsv.gz"
    corrupt.write_bytes(b"this is not gzip")
    bg = BackgroundIpDb(corrupt)
    bg.wait(5)
    assert bg.status == "error"
    assert bg.lookup("142.250.79.46") is None


def test_download_replaces_file_only_when_valid(tmp_path):
    source = write_gz(tmp_path / "source.tsv.gz", SAMPLE)
    target = tmp_path / "data" / "db.tsv.gz"

    assert download(source.as_uri(), target) == 4
    assert IpOwnerDb.load(target).lookup("1.0.0.1").org == "CLOUDFLARENET"

    empty = write_gz(tmp_path / "empty.tsv.gz", [])
    with pytest.raises(ValueError):
        download(empty.as_uri(), target)
    assert len(IpOwnerDb.load(target)) == 4  # the old database is still there
    assert not target.with_suffix(".download").exists()


def test_download_failure_keeps_old_file(tmp_path):
    target = write_gz(tmp_path / "db.tsv.gz", SAMPLE)
    with pytest.raises(OSError):
        download((tmp_path / "does-not-exist.gz").as_uri(), target)
    assert len(IpOwnerDb.load(target)) == 4
