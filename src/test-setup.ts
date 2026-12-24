import { beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';

// Belt-and-braces: guarantee a fresh TestBed before EVERY test, even if a
// previous file/test failed mid-setup (prevents 'already instantiated'
// cascades across spec files in the full suite).
beforeEach(() => {
  TestBed.resetTestingModule();
});
import 'zone.js';
import 'zone.js/plugins/vitest-patch';
