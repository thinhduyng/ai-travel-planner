package groups

import "testing"

func TestCapsAuthorizationAndIsolation(t *testing.T) {
	s := New()
	members := []string{"alice", "bob"}
	if err := s.Create("one", members, 100); err != nil {
		t.Fatal(err)
	}
	if err := s.Create("two", []string{"alice"}, 200); err != nil {
		t.Fatal(err)
	}
	members[0] = "mallory"
	if err := s.SetPersonalCap("one", "alice", "alice", 40); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct{ group, actor, target string }{
		{"missing", "alice", "alice"}, {"one", "mallory", "mallory"},
		{"one", "alice", "bob"}, {"one", "bob", "mallory"},
	} {
		if err := s.SetPersonalCap(tc.group, tc.actor, tc.target, 5); err == nil {
			t.Errorf("accepted personal cap update %+v", tc)
		}
	}
	if err := s.SetGroupCap("one", "mallory", 1); err == nil {
		t.Error("nonmember updated group cap")
	}
	if err := s.SetGroupCap("missing", "alice", 1); err == nil {
		t.Error("updated missing group")
	}
	if err := s.SetGroupCap("one", "bob", 120); err != nil {
		t.Fatal(err)
	}
	g, err := s.Get("one", "alice")
	if err != nil {
		t.Fatal(err)
	}
	if g.CapVND != 120 || g.Members["alice"] == nil || *g.Members["alice"] != 40 || g.Members["bob"] != nil {
		t.Fatalf("unexpected group: %+v", g)
	}
	*g.Members["alice"] = 1
	delete(g.Members, "bob")
	g, _ = s.Get("one", "alice")
	if *g.Members["alice"] != 40 || len(g.Members) != 2 {
		t.Fatal("returned group aliases internal state")
	}
	other, err := s.Get("two", "alice")
	if err != nil || other.CapVND != 200 || other.Members["alice"] != nil {
		t.Fatalf("groups not isolated: %+v, %v", other, err)
	}
	if _, err := s.Get("one", "mallory"); err == nil {
		t.Error("nonmember read group")
	}
	if _, err := s.Get("missing", "alice"); err == nil {
		t.Error("read missing group")
	}
}

func TestInvalidCapsAndCreation(t *testing.T) {
	s := New()
	if err := s.Create("bad", []string{"alice"}, -1); err == nil {
		t.Error("accepted negative group cap")
	}
	if err := s.Create("one", []string{"alice"}, 0); err != nil {
		t.Fatal(err)
	}
	if err := s.Create("one", []string{"bob"}, 2); err == nil {
		t.Error("overwrote existing group")
	}
	if err := s.Create("", []string{"alice"}, 0); err == nil {
		t.Error("accepted empty group ID")
	}
	if err := s.Create("empty", nil, 0); err == nil {
		t.Error("accepted empty members")
	}
	if err := s.Create("invalid", []string{""}, 0); err == nil {
		t.Error("accepted empty member ID")
	}
	if err := s.Create("duplicate", []string{"alice", "alice"}, 0); err == nil {
		t.Error("accepted duplicate member")
	}
	if err := s.SetGroupCap("one", "alice", -1); err == nil {
		t.Error("accepted negative group cap")
	}
	if err := s.SetPersonalCap("one", "alice", "alice", -1); err == nil {
		t.Error("accepted negative personal cap")
	}
	if err := s.SetPersonalCap("one", "alice", "alice", 0); err != nil {
		t.Fatal(err)
	}
	g, err := s.Get("one", "alice")
	if err != nil || g.CapVND != 0 || g.Members["alice"] == nil || *g.Members["alice"] != 0 {
		t.Fatalf("invalid updates changed state: %+v, %v", g, err)
	}
}
