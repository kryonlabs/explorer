type Names = Record<string,string>;
type History = {back:string[];forward:string[]};
export function normalize(path:string):string;
export function isNetworkPath(path:string,names:Names):boolean;
export function virtualLabel(path:string,names:Names):string;
export function resolveLocation(base:string,input:string,home:string,names:Names):string;
export function breadcrumbTrail(cwd:string,parents:Names,names:Names):string[];
export function visitHistory(cwd:string,back:string[],forward:string[],track:boolean,limit:number):History;
export function historyStep(cwd:string,back:string[],forward:string[],previous:boolean,distance:number):(History & {cwd:string})|null;
