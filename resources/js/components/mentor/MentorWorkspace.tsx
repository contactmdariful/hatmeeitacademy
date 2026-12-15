import {useState} from "react";
import {useMutation,useQueryClient} from "@tanstack/react-query";
import {useServerFn} from "@tanstack/react-start";
import {toast} from "sonner";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from "@/components/ui/select";
import {saveMentorPayoutAccount} from "@/lib/mentor.functions";
export function PayoutAccount({account}:{account:{method:string;account_name:string;account_number:string;bank_name:string;routing_number:string}|null}) {
  const [form,setForm]=useState({method:account?.method??"bank",account_name:account?.account_name??"",account_number:account?.account_number??"",bank_name:account?.bank_name??"",routing_number:account?.routing_number??""});
  const qc=useQueryClient(); const save=useServerFn(saveMentorPayoutAccount);
  const mutation=useMutation({mutationFn:()=>save({data:{...form,method:form.method as "bank"|"bkash"|"nagad"|"rocket"}}),onSuccess:()=>{qc.invalidateQueries({queryKey:["mentor"]});toast.success("Payout details saved");},onError:(e:Error)=>toast.error(e.message)});
  return <section className="border-t border-border pt-6"><h2 className="text-lg font-semibold">Payout account</h2><form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();mutation.mutate();}}><div><Label>Method</Label><Select value={form.method} onValueChange={method=>setForm({...form,method})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['bank','bkash','nagad','rocket'].map(m=><SelectItem key={m} value={m} className="capitalize">{m}</SelectItem>)}</SelectContent></Select></div>{(['account_name','account_number','bank_name','routing_number'] as const).map(key=><div key={key}><Label htmlFor={key} className="capitalize">{key.replaceAll('_',' ')}</Label><Input id={key} required={key==="account_name"||key==="account_number"} minLength={key==="account_name"?2:key==="account_number"?5:undefined} maxLength={key==="account_number"?80:key==="routing_number"?40:120} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})} /></div>)}<Button type="submit" className="w-fit" disabled={mutation.isPending}>Save payout details</Button></form></section>;
}