export const roles=["holder","agent","underwriter","claims","finance","admin"] as const;
export type Role=typeof roles[number];
export type Section="overview"|"policies"|"quotes"|"endorsements"|"claims"|"analytics"|"archive"|"notifications"|"audit"|"system";
export type Nav={id:Section;label:string}
export const roleNames:Record<Role,string>={holder:"Policyholder",agent:"Insurance agent",underwriter:"Underwriter",claims:"Claims officer",finance:"Finance officer",admin:"Administrator"}
const item=(id:Section,label:string):Nav=>({id,label});
export const navigation:Record<Role,Nav[]>={
 holder:[item("overview","Overview"),item("policies","My policies"),item("quotes","My quotes"),item("endorsements","Endorsements"),item("claims","My claims"),item("archive","Evidence archive")],
 agent:[item("overview","Overview"),item("quotes","Customer quotes"),item("policies","Assigned policies"),item("endorsements","Endorsements")],
 underwriter:[item("overview","Overview"),item("quotes","Quote reviews"),item("endorsements","Endorsement reviews"),item("claims","Appeals"),item("policies","Assigned policies")],
 claims:[item("overview","Overview"),item("claims","Claims queue"),item("policies","Assigned policies"),item("analytics","Claims analytics"),item("archive","Evidence archive")],
 finance:[item("overview","Overview"),item("claims","Settlements"),item("policies","Assigned policies")],
 admin:[item("overview","Overview"),item("analytics","Claims reports"),item("notifications","Notifications"),item("audit","Audit history"),item("system","System health")]
}
export function canVisit(role:Role,section:Section){return navigation[role].some(n=>n.id===section)}
export const primaryAction:Record<Role,{section:Section;label:string}>={holder:{section:"quotes",label:"Request a quote"},agent:{section:"quotes",label:"Create customer quote"},underwriter:{section:"quotes",label:"Review quotes"},claims:{section:"claims",label:"Open claims queue"},finance:{section:"claims",label:"Open settlements"},admin:{section:"analytics",label:"View claims reports"}}
export const visibleRoles=(value:string):value is Role=>roles.includes(value as Role)
export function matchRecord(query:string,...fields:(string|null|undefined)[]){const q=query.trim().toLowerCase();return !q||fields.some(f=>f?.toLowerCase().includes(q))}
