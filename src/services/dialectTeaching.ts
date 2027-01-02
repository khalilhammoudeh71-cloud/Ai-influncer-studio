import { getAuthHeaders } from './apiService';

export async function requestDialect(id:string,suffix='',options:RequestInit={}) {
 const response=await fetch('/api/dialect-teaching/'+id+suffix,{...options,signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(75000)]):AbortSignal.timeout(75000),headers:{'Content-Type':'application/json',...await getAuthHeaders()}});
 const data=await response.json();if(!response.ok)throw Object.assign(new Error(data.error||'Dialect request failed.'),{status:response.status});return data;
}
