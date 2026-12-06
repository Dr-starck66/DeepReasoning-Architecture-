import json
import base64
import socket
import tempfile
import unittest
from pathlib import Path
from resilience import blob_sha, recover

REPO = 'Dr-starck66/DeepReasoning-Architecture-'
COMMIT = '7d894dc3e4e232238ad8289e367a919221b93ff7'
PATH = 'research/math_lab_service/package.json'
SHA = '3ea4f17ab8aab0b3a2f959e33d5900e8c865b69b'
SNAP = json.loads(Path(__file__).with_name('snapshot.json').read_text())
def dns_failure(*args): raise socket.gaierror(-2, 'Name or service not known')

class Recovery(unittest.TestCase):
    def setUp(self): self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
    def run_recovery(self, snapshot=SNAP, fetch=dns_failure):
        return recover(REPO,COMMIT,PATH,SHA,self.tmp.name,snapshot,fetch)
    def test_connector_after_dns_failure(self):
        data, trace = self.run_recovery()
        self.assertEqual(blob_sha(data), SHA)
        self.assertEqual([x['status'] for x in trace], ['FAIL','PASS'])
    def test_offline_cache(self):
        self.run_recovery()
        _, trace = self.run_recovery(None)
        self.assertEqual(trace[-1]['source'], 'verified_local_cache')
    def test_corrupt_snapshot_rejected(self):
        with self.assertRaises(RuntimeError): self.run_recovery({PATH:{**SNAP[PATH],'content':'bad'}})
    def test_wrong_commit_rejected(self):
        with self.assertRaises(RuntimeError): self.run_recovery({PATH:{**SNAP[PATH],'commit':'0'*40}})
    def test_corrupt_direct_falls_back(self):
        _,trace=self.run_recovery(fetch=lambda *a:b'bad')
        self.assertEqual(trace[-1]['source'],'authorized_connector_snapshot')
    def test_total_failure(self):
        with self.assertRaises(RuntimeError): self.run_recovery(None)
    def test_corrupt_cache(self):
        self.run_recovery()
        (Path(self.tmp.name)/REPO/COMMIT/PATH).write_bytes(b'bad')
        with self.assertRaises(RuntimeError): self.run_recovery(None)
    def test_path_traversal(self):
        with self.assertRaises(ValueError): recover(REPO,COMMIT,'../bad',SHA,self.tmp.name,SNAP,dns_failure)
    def test_binary_snapshot_and_cache(self):
        binary = bytes(range(256)) * 16
        sha = blob_sha(binary)
        snapshot = {PATH:{**SNAP[PATH], 'sha':sha, 'encoding':'base64', 'content':base64.encodebytes(binary).decode('ascii')}}
        data, trace = recover(REPO,COMMIT,PATH,sha,self.tmp.name,snapshot,dns_failure)
        self.assertEqual(data,binary)
        self.assertEqual(trace[-1]['source'],'authorized_connector_snapshot')
        data, trace = recover(REPO,COMMIT,PATH,sha,self.tmp.name,None,dns_failure)
        self.assertEqual(data,binary)
        self.assertEqual(trace[-1]['source'],'verified_local_cache')
    def test_invalid_base64(self):
        with self.assertRaises(RuntimeError): self.run_recovery({PATH:{**SNAP[PATH],'encoding':'base64','content':'%%%'}})
    def test_corrupt_binary(self):
        with self.assertRaises(RuntimeError): self.run_recovery({PATH:{**SNAP[PATH],'encoding':'base64','content':'AAEC'}})
    def test_unsupported_encoding(self):
        with self.assertRaises(RuntimeError): self.run_recovery({PATH:{**SNAP[PATH],'encoding':'hex'}})
    def test_oversized_direct(self):
        _,trace=self.run_recovery(fetch=lambda *a:b'x'*(8*1024*1024+1))
        self.assertEqual(trace[-1]['source'],'authorized_connector_snapshot')
if __name__=='__main__': unittest.main()
