import {describe,expect,it} from "vitest";
import {roles,canVisit,navigation,primaryAction,matchRecord,visibleRoles} from "../apps/frontend/app/navigation.js";
describe("role dashboard navigation",()=>{
 it("provides reachable primary actions for every supported role",()=>{
  for(const role of roles){expect(canVisit(role,"overview")).toBe(true);expect(canVisit(role,primaryAction[role].section)).toBe(true);expect(new Set(navigation[role].map(n=>n.id)).size).toBe(navigation[role].length)}
 });
 it("isolates privileged navigation",()=>{
  for(const role of roles.filter(r=>r!=="admin")) for(const section of ["audit","notifications","system"] as const)expect(canVisit(role,section)).toBe(false);
  expect(canVisit("holder","analytics")).toBe(false);
  expect(canVisit("admin","claims")).toBe(false);
  expect(visibleRoles("unknown")).toBe(false);
 });
 it("matches trimmed case-insensitive identifiers and empty searches",()=>{
  expect(matchRecord(" ic-1001 ",null,"IC-1001")).toBe(true);
  expect(matchRecord("  ",undefined)).toBe(true);
  expect(matchRecord("IC-1002","IC-1001")).toBe(false);
 });
});
