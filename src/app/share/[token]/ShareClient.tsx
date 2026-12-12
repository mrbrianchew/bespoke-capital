'use client'

import { useEffect, useState, useRef } from 'react'
import FinancialPlanView from '@/app/dashboard/report/FinancialPlanView'

interface Policy {
  id: string; categoryCode: string; policyTypeCode: string
  companyName: string; productName: string
  policyholder: string; lifeAssured: string; policyNo: string
  briefDescription: string
  baseDeath: number; baseTPD: number; baseAdvCI: number; baseEarlyCI: number
  sumAssured: number; monthlyBenefit: number; multiplier: number
  multiplierEnd?: number; coverStep: number; stepDownPct?: number
  currentCashValue: number; premiumMedisave: number; premiumCash: number
  premiumMode: string; frequency: string
  inceptionDate: string; premiumMaturity: string; coverageMaturity: string
  status: string; remarks: string; person: string
  isUSD?: boolean; fxRate?: number
}

const ACTIVE_STATUSES = ['In-Force', 'Premium Holiday', 'Paid-up']

// Family / Couple links (person === 'all') show one tab per person. Each tab is
// the same view that person's own link gives, so cover is never added together.
type TabKey = 'client' | 'spouse' | 'dependents'
interface Household {
  policies: Policy[]
  claims: any[]
  labels: Record<string, string>
  ages: Record<string, number | null>
}

function belongsToTab(p: Policy, tab: TabKey): boolean {
  if (tab === 'dependents') return typeof p.person === 'string' && p.person.startsWith('child_')
  return p.person === tab
}

function tabsFor(labels: Record<string, string>): { key: TabKey; label: string }[] {
  const childKeys = Object.keys(labels).filter(k => k.startsWith('child_'))
  const tabs: { key: TabKey; label: string }[] = [{ key: 'client', label: labels.client || 'Client' }]
  if (labels.spouse) tabs.push({ key: 'spouse', label: labels.spouse })
  if (childKeys.length > 0) tabs.push({ key: 'dependents', label: childKeys.length === 1 ? labels[childKeys[0]] : 'Dependents' })
  return tabs
}

function fmt(n: number|null|undefined) {
  if (!n || n===0) return '—'
  return '$' + Math.round(n).toLocaleString()
}
function formatDate(d: string) {
  if (!d) return '—'
  if (['Lifetime','Renewable'].includes(d)||d.startsWith('Age ')) return d
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return new Date(d).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})
  }
  return d
}
function toSGD(val: number, p: Policy) { return p.isUSD ? val*(p.fxRate||1.35) : val }
// Same annualization as annualPrem, but returns the Cash/Credit Card and
// Medisave/Non-Cash components separately — cash+medisave always equals
// annualPrem(p) exactly, this is a decomposition, not a second calculation.
function annualPremSplit(p: Policy): { cash: number; medisave: number } {
  if (p.status === 'Paid-up' || p.status === 'Premium Holiday') return { cash: 0, medisave: 0 }
  const cash = p.isUSD ? (p.premiumCash||0)*(p.fxRate||1.35) : (p.premiumCash||0)
  const ms   = p.premiumMedisave||0
  const mult = p.frequency==='Semi-Annual' ? 2
    : p.frequency==='Quarterly' ? 4
    : p.frequency==='Monthly'   ? 12
    : p.frequency==='Single'    ? 0
    : 1
  return { cash: cash*mult, medisave: ms*mult }
}
function annualPrem(p: Policy) {
  const cash = p.isUSD ? (p.premiumCash||0)*(p.fxRate||1.35) : (p.premiumCash||0)
  const total = cash + (p.premiumMedisave||0)
  switch(p.frequency) {
    case 'Semi-Annual': return total*2
    case 'Quarterly': return total*4
    case 'Monthly': return total*12
    case 'Single': return 0 // one-time payment, not a recurring annual premium
    default: return total
  }
}
function getMultiplied(p: Policy, key: 'baseDeath'|'baseTPD'|'baseAdvCI'|'baseEarlyCI') {
  return (p[key]||0) * (p.multiplier||1)
}

const th: React.CSSProperties = {
  padding:'8px 12px',textAlign:'left',fontSize:9,letterSpacing:'0.1em',
  textTransform:'uppercase',color:'#888070',fontWeight:500,
}
const td: React.CSSProperties = {
  padding:'10px 12px',verticalAlign:'top',fontSize:11,color:'#1C1A17',
}

function PasswordGate({ hint, onUnlock, wrongPw, firm }: { hint: string; onUnlock: (pw: string) => void; wrongPw?: boolean; firm: string }) {
  const [pw, setPw] = useState('')
  const [localError, setLocalError] = useState(false)

  useEffect(() => { if (wrongPw) setLocalError(true) }, [wrongPw])

  function attempt() {
    if (!pw.trim()) return
    setLocalError(false)
    onUnlock(pw.trim())
  }

  return (
    <div style={{minHeight:'100vh',background:'#1C1A17',display:'flex',alignItems:'center',justifyContent:'center',padding:24,fontFamily:'Inter,sans-serif'}}>
      <div style={{width:'100%',maxWidth:420}}>
        <div style={{textAlign:'center',marginBottom:40}}>
          <div style={{fontSize:11,letterSpacing:'0.2em',textTransform:'uppercase',color:'rgba(168,131,74,0.7)',marginBottom:12}}>{firm}</div>
          <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:28,fontWeight:300,color:'#F0EDE8',marginBottom:8}}>Protected Document</div>
          <div style={{width:40,height:1,background:'#A8834A',margin:'0 auto'}}/>
        </div>
        <div style={{background:'rgba(255,255,255,0.04)',border:'0.5px solid rgba(255,255,255,0.1)',padding:'28px 32px'}}>
          <div style={{fontSize:13,color:'rgba(255,255,255,0.55)',lineHeight:1.7,marginBottom:28,textAlign:'center'}}>
            {hint}
          </div>
          <div style={{marginBottom:16}}>
            <input
              type="password"
              value={pw}
              onChange={e=>{setPw(e.target.value);setLocalError(false)}}
              onKeyDown={e=>e.key==='Enter'&&attempt()}
              placeholder="Enter password"
              style={{
                width:'100%',padding:'12px 16px',
                background:'rgba(255,255,255,0.06)',
                border:`0.5px solid ${localError?'#E08080':'rgba(255,255,255,0.15)'}`,
                color:'#F0EDE8',fontSize:15,outline:'none',
                fontFamily:'DM Mono,monospace',letterSpacing:'0.08em',
                boxSizing:'border-box' as const,
              }}
            />
            {localError && <div style={{fontSize:11,color:'#E08080',marginTop:6,textAlign:'center'}}>Incorrect password. Please try again.</div>}
          </div>
          <button onClick={attempt} style={{
            width:'100%',padding:'12px',background:'#A8834A',color:'white',
            border:'none',cursor:'pointer',fontSize:13,letterSpacing:'0.1em',
            textTransform:'uppercase' as const,fontFamily:'Inter,sans-serif',fontWeight:500,
          }}>
            Access Document
          </button>
        </div>
        <div style={{textAlign:'center',marginTop:24,fontSize:11,color:'rgba(255,255,255,0.2)'}}>
          This document is confidential and intended solely for the named recipient.
        </div>
      </div>
    </div>
  )
}

const cardWrap: React.CSSProperties = { background:'white', border:'0.5px solid #E0DDD6', borderRadius:10, padding:'14px 16px', marginBottom:10 }
const cardLabel: React.CSSProperties = { fontSize:9, letterSpacing:'0.08em', textTransform:'uppercase', color:'#AAA', marginBottom:1 }
const cardValue: React.CSSProperties = { fontSize:12, color:'#1C1A17', fontFamily:'DM Mono,monospace' }

function CardDates({ p }: { p: Policy }) {
  return (
    <div style={{fontSize:10,color:'#888',lineHeight:1.7,marginTop:10,paddingTop:10,borderTop:'0.5px solid #ECEAE4'}}>
      <div>Start: {formatDate(p.inceptionDate)} &nbsp;·&nbsp; Prem: {formatDate(p.premiumMaturity)} &nbsp;·&nbsp; Cov: {formatDate(p.coverageMaturity)}</div>
    </div>
  )
}

function ROPolicyTable({ policies, cat }: { policies: Policy[]; cat: string }) {
  const isEssential = ['medical','ltc','general'].includes(cat)
  const isLife = cat === 'life'

  if (isEssential) {
    const hasMedisave = policies.some(p=>(p.premiumMedisave||0)>0)
    return (
      <>
        <div className="pf-table">
          <div style={{overflowX:'auto'}}>
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:11,minWidth:560}}>
            <thead>
              <tr style={{background:'#FAFAF8',borderBottom:'1px solid #E0DDD6'}}>
                <th style={th}>Insurer · Product</th>
                <th style={th}>Brief Description</th>
                {hasMedisave && <th style={{...th,width:80}}>Prem (MS)</th>}
                <th style={{...th,width:80}}>Prem (Cash)</th>
                <th style={{...th,width:60}}>Freq.</th>
                <th style={{...th,width:160}}>Dates</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((p,i)=>(
                <tr key={p.id} style={{background:i%2===0?'white':'#FAFAF8',borderBottom:'0.5px solid #ECEAE4'}}>
                  <td style={td}>
                    <div style={{fontWeight:500}}>{p.companyName}{p.productName?` · ${p.productName}`:''}</div>
                    {p.policyNo&&<div style={{fontSize:10,color:'#888',fontFamily:'DM Mono,monospace'}}>{p.policyNo}</div>}
                    {(p.policyholder||p.lifeAssured)&&<div style={{fontSize:10,color:'#888'}}>
                      {p.policyholder&&`PH: ${p.policyholder}`}
                      {p.lifeAssured&&p.lifeAssured!==p.policyholder&&` · LA: ${p.lifeAssured}`}
                    </div>}
                  </td>
                  <td style={{...td,color:'#555'}}>{p.briefDescription||'—'}</td>
                  {hasMedisave&&<td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(p.premiumMedisave)}</td>}
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(p.premiumCash)}</td>
                  <td style={{...td,color:'#888'}}>{p.frequency||'—'}</td>
                  <td style={td}>
                    <div style={{fontSize:10,color:'#888',lineHeight:1.7}}>
                      <div>Start: {formatDate(p.inceptionDate)}</div>
                      <div>Prem: {formatDate(p.premiumMaturity)}</div>
                      <div>Cov: {formatDate(p.coverageMaturity)}</div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
        <div className="pf-cards">
          {policies.map(p=>(
            <div key={p.id} style={cardWrap}>
              <div style={{fontWeight:600,fontSize:13,color:'#1C1A17'}}>{p.companyName}{p.productName?` · ${p.productName}`:''}</div>
              {p.policyNo&&<div style={{fontSize:10,color:'#999',fontFamily:'DM Mono,monospace',marginTop:2}}>{p.policyNo}</div>}
              {(p.policyholder||p.lifeAssured)&&<div style={{fontSize:11,color:'#888',marginTop:4}}>
                {p.policyholder&&`PH: ${p.policyholder}`}
                {p.lifeAssured&&p.lifeAssured!==p.policyholder&&` · LA: ${p.lifeAssured}`}
              </div>}
              {p.briefDescription&&<div style={{fontSize:11,color:'#555',marginTop:6}}>{p.briefDescription}</div>}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px 16px',marginTop:10}}>
                {hasMedisave && <div><div style={cardLabel}>Prem (MS)</div><div style={cardValue}>{fmt(p.premiumMedisave)}</div></div>}
                <div><div style={cardLabel}>Prem (Cash)</div><div style={cardValue}>{fmt(p.premiumCash)}</div></div>
                <div><div style={cardLabel}>Frequency</div><div style={{fontSize:12,color:'#555'}}>{p.frequency||'—'}</div></div>
              </div>
              <CardDates p={p}/>
            </div>
          ))}
        </div>
      </>
    )
  }

  if (isLife) {
    return (
      <>
        <div className="pf-table">
          <div style={{overflowX:'auto'}}>
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:11,minWidth:560}}>
            <thead>
              <tr style={{background:'#FAFAF8',borderBottom:'1px solid #E0DDD6'}}>
                <th style={th}>Insurer · Product</th>
                <th style={{...th,width:90}}>Death</th>
                <th style={{...th,width:90}}>TPD</th>
                <th style={{...th,width:90}}>Adv. CI</th>
                <th style={{...th,width:90}}>Early CI</th>
                <th style={{...th,width:90}}>Premium</th>
                <th style={{...th,width:60}}>Freq.</th>
                <th style={{...th,width:160}}>Dates</th>
              </tr>
            </thead>
            <tbody>
              {policies.map((p,i)=>(
                <tr key={p.id} style={{background:i%2===0?'white':'#FAFAF8',borderBottom:'0.5px solid #ECEAE4'}}>
                  <td style={td}>
                    <div style={{fontWeight:500}}>{p.companyName}{p.productName?` · ${p.productName}`:''}</div>
                    {p.policyNo&&<div style={{fontSize:10,color:'#888',fontFamily:'DM Mono,monospace'}}>{p.policyNo}</div>}
                    {(p.policyholder||p.lifeAssured)&&<div style={{fontSize:10,color:'#888'}}>
                      {p.policyholder&&`PH: ${p.policyholder}`}
                      {p.lifeAssured&&p.lifeAssured!==p.policyholder&&` · LA: ${p.lifeAssured}`}
                    </div>}
                    {p.multiplier>1&&<div style={{fontSize:10,color:'#A8834A'}}>{p.multiplier}× to age {p.multiplierEnd}</div>}
                  </td>
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(toSGD(getMultiplied(p,'baseDeath'),p))}</td>
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(toSGD(getMultiplied(p,'baseTPD'),p))}</td>
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(toSGD(getMultiplied(p,'baseAdvCI'),p))}</td>
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(toSGD(getMultiplied(p,'baseEarlyCI'),p))}</td>
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>
                    {fmt(p.premiumCash)}
                    {p.premiumMedisave>0&&<div style={{fontSize:10,color:'#888'}}>+{fmt(p.premiumMedisave)} MS</div>}
                  </td>
                  <td style={{...td,color:'#888'}}>{p.frequency||'—'}</td>
                  <td style={td}>
                    <div style={{fontSize:10,color:'#888',lineHeight:1.7}}>
                      <div>Start: {formatDate(p.inceptionDate)}</div>
                      <div>Prem: {formatDate(p.premiumMaturity)}</div>
                      <div>Cov: {formatDate(p.coverageMaturity)}</div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
        <div className="pf-cards">
          {policies.map(p=>(
            <div key={p.id} style={cardWrap}>
              <div style={{fontWeight:600,fontSize:13,color:'#1C1A17'}}>{p.companyName}{p.productName?` · ${p.productName}`:''}</div>
              {p.policyNo&&<div style={{fontSize:10,color:'#999',fontFamily:'DM Mono,monospace',marginTop:2}}>{p.policyNo}</div>}
              {(p.policyholder||p.lifeAssured)&&<div style={{fontSize:11,color:'#888',marginTop:4}}>
                {p.policyholder&&`PH: ${p.policyholder}`}
                {p.lifeAssured&&p.lifeAssured!==p.policyholder&&` · LA: ${p.lifeAssured}`}
              </div>}
              {p.multiplier>1&&<div style={{fontSize:11,color:'#A8834A',marginTop:4}}>{p.multiplier}× to age {p.multiplierEnd}</div>}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px 16px',marginTop:10}}>
                <div><div style={cardLabel}>Death</div><div style={cardValue}>{fmt(toSGD(getMultiplied(p,'baseDeath'),p))}</div></div>
                <div><div style={cardLabel}>TPD</div><div style={cardValue}>{fmt(toSGD(getMultiplied(p,'baseTPD'),p))}</div></div>
                <div><div style={cardLabel}>Adv. CI</div><div style={cardValue}>{fmt(toSGD(getMultiplied(p,'baseAdvCI'),p))}</div></div>
                <div><div style={cardLabel}>Early CI</div><div style={cardValue}>{fmt(toSGD(getMultiplied(p,'baseEarlyCI'),p))}</div></div>
                <div><div style={cardLabel}>Premium</div><div style={cardValue}>{fmt(p.premiumCash)}{p.premiumMedisave>0&&<span style={{color:'#888'}}> +{fmt(p.premiumMedisave)} MS</span>}</div></div>
                <div><div style={cardLabel}>Frequency</div><div style={{fontSize:12,color:'#555'}}>{p.frequency||'—'}</div></div>
              </div>
              <CardDates p={p}/>
            </div>
          ))}
        </div>
      </>
    )
  }

  return (
    <>
      <div className="pf-table">
        <div style={{overflowX:'auto'}}>
        <table style={{width:'100%',borderCollapse:'collapse',fontSize:11,minWidth:560}}>
          <thead>
            <tr style={{background:'#FAFAF8',borderBottom:'1px solid #E0DDD6'}}>
              <th style={th}>Insurer · Product</th>
              <th style={{...th,width:110}}>Death Benefit</th>
              <th style={{...th,width:90}}>Premium</th>
              <th style={{...th,width:60}}>Freq.</th>
              <th style={{...th,width:160}}>Dates</th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p,i)=>{
              const mainBen = p.baseDeath||p.baseAdvCI||p.monthlyBenefit||p.sumAssured
              return(
                <tr key={p.id} style={{background:i%2===0?'white':'#FAFAF8',borderBottom:'0.5px solid #ECEAE4'}}>
                  <td style={td}>
                    <div style={{fontWeight:500}}>{p.companyName}{p.productName?` · ${p.productName}`:''}</div>
                    {p.policyNo&&<div style={{fontSize:10,color:'#888',fontFamily:'DM Mono,monospace'}}>{p.policyNo}</div>}
                  </td>
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(mainBen)}</td>
                  <td style={{...td,fontFamily:'DM Mono,monospace'}}>{fmt(p.premiumCash)}</td>
                  <td style={{...td,color:'#888'}}>{p.frequency||'—'}</td>
                  <td style={td}>
                    <div style={{fontSize:10,color:'#888',lineHeight:1.7}}>
                      <div>Start: {formatDate(p.inceptionDate)}</div>
                      <div>Prem: {formatDate(p.premiumMaturity)}</div>
                      <div>Cov: {formatDate(p.coverageMaturity)}</div>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      </div>
      <div className="pf-cards">
        {policies.map(p=>{
          const mainBen = p.baseDeath||p.baseAdvCI||p.monthlyBenefit||p.sumAssured
          return (
            <div key={p.id} style={cardWrap}>
              <div style={{fontWeight:600,fontSize:13,color:'#1C1A17'}}>{p.companyName}{p.productName?` · ${p.productName}`:''}</div>
              {p.policyNo&&<div style={{fontSize:10,color:'#999',fontFamily:'DM Mono,monospace',marginTop:2}}>{p.policyNo}</div>}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'8px 16px',marginTop:10}}>
                <div><div style={cardLabel}>Death Benefit</div><div style={cardValue}>{fmt(mainBen)}</div></div>
                <div><div style={cardLabel}>Premium</div><div style={cardValue}>{fmt(p.premiumCash)}</div></div>
                <div><div style={cardLabel}>Frequency</div><div style={{fontSize:12,color:'#555'}}>{p.frequency||'—'}</div></div>
              </div>
              <CardDates p={p}/>
            </div>
          )
        })}
      </div>
    </>
  )
}

function CoverageTimeline({ policies, personAge, personName }: { policies: Policy[]; personAge: number; personName: string }) {
  const W=600,H=160,PL=50,PR=12,PT=16,PB=24
  const iW=W-PL-PR, iH=H-PT-PB
  const COL_D='#C8A96E', COL_T='#8B9DAF', COL_CI='#7FAAA0'

  const timeline: {age:number;d:number;t:number;ci:number}[] = []
  for (let age=personAge; age<=100; age++) {
    let d=0,t=0,ci=0
    for (const p of policies) {
      const mult = p.multiplier>1?p.multiplier:1
      const multEnd = p.multiplierEnd||999
      const actMult = age<=multEnd?mult:1
      let stepFactor = 1
      if (p.coverStep && p.stepDownPct && age > multEnd) {
        // Each year after multiplier ends, reduce by stepDownPct% — but only for coverStep years
        const yearsIntoStep = Math.min(age - multEnd, p.coverStep)
        stepFactor = Math.max(0, 1 - yearsIntoStep * ((p.stepDownPct||0) / 100))
      }
      // Check maturity — coverageMaturity can be stored as "Age N", "Lifetime"/
      // "Renewable", or an actual YYYY-MM-DD date. Must match dashboard's
      // _coverAtAge logic exactly or the client-facing timeline diverges from
      // what the advisor sees internally.
      if (p.coverageMaturity&&!['Lifetime','Renewable'].includes(p.coverageMaturity)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(p.coverageMaturity)) {
          const matYear  = new Date(p.coverageMaturity).getFullYear()
          const birthYear= new Date().getFullYear() - personAge
          if (age > matYear - birthYear) continue
        } else if (p.coverageMaturity.startsWith('Age ')) {
          if (age>parseInt(p.coverageMaturity.replace('Age ',''))) continue
        }
      }
      d += toSGD((p.baseDeath||0)*actMult*stepFactor, p)
      t += toSGD((p.baseTPD||0)*actMult*stepFactor, p)
      ci += toSGD(Math.max((p.baseAdvCI||0),(p.baseEarlyCI||0))*actMult*stepFactor, p)
    }
    timeline.push({age,d,t,ci})
  }

  const maxV = Math.max(...timeline.map(r=>Math.max(r.d,r.t,r.ci)),1)
  const bSlot = iW/timeline.length
  const xOf = (i:number) => PL+i*bSlot+bSlot/2
  const yOf = (v:number) => PT+iH-Math.min(1,v/maxV)*iH
  const fmtAx = (n:number) => n>=1e6?`$${(n/1e6).toFixed(1)}M`:n>=1e3?`$${(n/1e3).toFixed(0)}K`:''
  const ticks=[0,0.25,0.5,0.75,1]

  return (
    <div style={{background:'white',border:'0.5px solid #E0DDD6',borderRadius:12,padding:'18px 20px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12}}>
        <div>
          <div style={{fontSize:10,letterSpacing:'0.1em',textTransform:'uppercase',color:'#888',marginBottom:4}}>Coverage Timeline</div>
          <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:16,color:'#1A1A1A'}}>{personName} · Age {personAge} — 100</div>
        </div>
        <div style={{display:'flex',gap:16}}>
          {[{c:COL_D,l:'Death'},{c:COL_T,l:'TPD'},{c:COL_CI,l:'CI'}].map(lg=>(
            <div key={lg.l} style={{display:'flex',alignItems:'center',gap:5}}>
              <div style={{width:10,height:10,background:lg.c,borderRadius:2}}/>
              <span style={{fontSize:10,color:'#666'}}>{lg.l}</span>
            </div>
          ))}
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:'block',overflow:'visible'}}>
        {ticks.map(f=>{
          const y=PT+iH-f*iH
          return <g key={f}>
            <line x1={PL} y1={y} x2={PL+iW} y2={y} stroke="#F0F0F0" strokeWidth="1"/>
            <text x={PL-8} y={y+3.5} fontSize="9" fill="#AAA" textAnchor="end">{fmtAx(maxV*f)}</text>
          </g>
        })}
        {timeline.map((row,i)=>{
          const cx=xOf(i); const w3=Math.max(2,bSlot/3-0.5)
          return <g key={row.age}>
            <rect x={cx-bSlot/2} y={yOf(row.d)} width={w3} height={Math.max(0,iH-(yOf(row.d)-PT))} fill={COL_D} rx="1" opacity="0.85"/>
            <rect x={cx-bSlot/2+w3+0.5} y={yOf(row.t)} width={w3} height={Math.max(0,iH-(yOf(row.t)-PT))} fill={COL_T} rx="1" opacity="0.85"/>
            <rect x={cx-bSlot/2+w3*2+1} y={yOf(row.ci)} width={w3} height={Math.max(0,iH-(yOf(row.ci)-PT))} fill={COL_CI} rx="1" opacity="0.85"/>
          </g>
        })}
        <line x1={PL} y1={PT+iH} x2={PL+iW} y2={PT+iH} stroke="#E5E5E5" strokeWidth="1"/>
        {timeline.filter(r=>r.age%5===0||r.age===personAge).map(r=>(
          <text key={r.age} x={xOf(timeline.indexOf(r))} y={PT+iH+16} fontSize="9" fill="#AAA" textAnchor="middle">{r.age}</text>
        ))}
      </svg>
      <div style={{fontSize:10,color:'#AAA',marginTop:4,fontStyle:'italic'}}>Excludes Accidental Death/TPD benefits and Endowment/Annuity sum assured</div>
    </div>
  )
}

function PremiumSchedule({ policies }: { policies: Policy[] }) {
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  function payMonths(p: Policy): number[] {
    const sm = p.inceptionDate ? new Date(p.inceptionDate).getMonth()+1 : 1
    switch(p.frequency) {
      case 'Monthly': return [1,2,3,4,5,6,7,8,9,10,11,12]
      case 'Quarterly': return [0,1,2,3].map(i=>((sm-1+i*3)%12)+1)
      case 'Semi-Annual': return [0,1].map(i=>((sm-1+i*6)%12)+1)
      case 'Annual': return [sm]
      case 'Single': return []
      default: return [sm]
    }
  }
  const monthly = MONTHS.map((_,mi)=>{
    let total=0
    for (const p of policies) {
      if (payMonths(p).includes(mi+1)) {
        const cash = p.isUSD?(p.premiumCash||0)*(p.fxRate||1.35):(p.premiumCash||0)
        total += cash+(p.premiumMedisave||0)
      }
    }
    return total
  })
  const maxM = Math.max(...monthly,1)

  return (
    <div style={{background:'white',border:'0.5px solid #E0DDD6',borderRadius:12,padding:'18px 20px'}}>
      <div style={{fontSize:10,letterSpacing:'0.1em',textTransform:'uppercase',color:'#888',marginBottom:12}}>Premium Schedule</div>
      <div style={{display:'flex',flexDirection:'column',gap:5}}>
        {MONTHS.map((mon,mi)=>{
          const amt=monthly[mi]; const pct=maxM>0?(amt/maxM)*100:0
          return (
            <div key={mon} style={{display:'grid',gridTemplateColumns:'32px 1fr 80px',alignItems:'center',gap:10}}>
              <div style={{fontSize:11,color:amt>0?'#444':'#BBB',fontWeight:amt>0?500:400}}>{mon}</div>
              <div style={{background:'#F5F5F5',height:7,borderRadius:20,overflow:'hidden'}}>
                <div style={{height:'100%',borderRadius:20,width:`${pct}%`,background:'#C8A96E'}}/>
              </div>
              <div style={{fontSize:11,fontFamily:'DM Mono,monospace',color:amt>0?'#1A1A1A':'#CCC',textAlign:'right'}}>
                {amt>0?`$${Math.round(amt).toLocaleString()}`:'—'}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function RemarksBox({ policies, cat }: { policies: Policy[]; cat: string }) {
  const withRemarks = policies.filter(p=>p.remarks?.trim())
  return (
    <div style={{border:'0.5px solid #E0DDD6',background:'#FAFAF8',marginTop:0}}>
      <div style={{fontSize:9,letterSpacing:'0.1em',textTransform:'uppercase',color:'#888',padding:'6px 12px',borderBottom:'0.5px solid #E0DDD6',background:'white'}}>Remarks</div>
      {withRemarks.length>0 ? (
        <div style={{padding:'10px 12px'}}>
          {withRemarks.map(p=>(
            <div key={p.id} style={{fontSize:11,color:'#555',lineHeight:1.6,marginBottom:6}}>
              <strong style={{color:'#1C1A17'}}>{p.companyName} {p.productName}</strong> — {p.remarks}
            </div>
          ))}
        </div>
      ) : (
        <div style={{height:56}}/>
      )}
    </div>
  )
}

export default function SharePage({ params }: { params: { token: string } }) {
  const [stage, setStage] = useState<'loading'|'gate'|'unlocked'|'expired'|'notfound'>('loading')
  const [hint, setHint] = useState('')
  const [wrongPw, setWrongPw] = useState(false)
  const [policies, setPolicies] = useState<Policy[]>([])
  const [clientAge, setClientAge] = useState(40)
  const [clientName, setClientName] = useState('')
  // Who the Portfolio share is actually for — may be the spouse or a single
  // dependent, not the client. Falls back to clientName/clientAge (set below)
  // when the API doesn't send one (older share types, or no match).
  const [sharedName, setSharedName] = useState('')
  const [sharedAge, setSharedAge] = useState<number | null>(null)
  const [shareType, setShareType] = useState<'portfolio'|'payment_summary'|'claims'|'financial_plan'>('portfolio')
  const [claimsShareData, setClaimsShareData] = useState<any[]>([])
  const [planSnapshot, setPlanSnapshot] = useState<any>(null)
  const [planLabel, setPlanLabel] = useState('')
  const [includedPersons, setIncludedPersons] = useState<string[]>([])
  const [statusOverrides, setStatusOverrides] = useState<Record<string, string>>({})
  const [personLabels, setPersonLabels] = useState<Record<string, string>>({})
  const [claimsHistory, setClaimsHistory] = useState<any[]>([])
  const [household, setHousehold] = useState<Household | null>(null)
  const [tab, setTab] = useState<TabKey>('client')
  const [advisorName, setAdvisorName] = useState('')
  const [firmName, setFirmName] = useState('Bespoke Capital')
  const year = new Date().getFullYear()
  const page1Ref = useRef<HTMLDivElement>(null)

  useEffect(() => { loadShare() }, [])

  async function loadShare() {
    const res = await fetch(`/api/share-data/${params.token}`)
    if (res.status === 404) { setStage('notfound'); return }
    const data = await res.json()
    if (data.expired) { setStage('expired'); return }
    setHint(data.hint || '')
    if (data.firm) setFirmName(data.firm)
    setStage('gate')
  }

  function showTab(next: TabKey, home: Household) {
    const own = home.policies.filter(p => belongsToTab(p, next))
    const active = own.filter(p => ACTIVE_STATUSES.includes(p.status))
    const ownIds = new Set(own.map(p => p.id))

    // Same naming / age rules as a single-person link: several children have no
    // one age to chart against, so the timeline is skipped for them.
    let name = home.labels[next] || 'Client'
    let age: number | null = home.ages[next] ?? null
    if (next === 'dependents') {
      const childKeys = Array.from(new Set(active.map(p => p.person)))
      name = childKeys.length === 1 ? home.labels[childKeys[0]] || 'Dependent' : 'Dependents'
      age = childKeys.length === 1 ? home.ages[childKeys[0]] ?? null : null
    }

    setTab(next)
    setPolicies(active)
    setSharedName(name)
    setSharedAge(age)
    setClaimsHistory(home.claims.filter(c => ownIds.has(c.policy_id)))
    window.scrollTo(0, 0)
  }

  async function handleUnlock(pw: string) {
    const res = await fetch(`/api/share-data/${params.token}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pw }),
    })
    if (res.status === 401) { setWrongPw(true); setTimeout(() => setWrongPw(false), 100); return }
    if (!res.ok) { setStage('notfound'); return }

    const responseData = await res.json()

    if (responseData.shareType === 'financial_plan') {
      setShareType('financial_plan')
      setPlanSnapshot(responseData.snapshot)
      setPlanLabel(responseData.label || '')
      if (responseData.advisorName) setAdvisorName(responseData.advisorName)
      if (responseData.firmName) setFirmName(responseData.firmName)
      setStage('unlocked')
      return
    }

    const { client, person, sharedPersonName, sharedPersonAge, policies: all, claimsHistory: claimsData, claimsShareData: claimsShare, shareType: sType, includedPersons: iPersons, statusOverrides: sOverrides, personLabels: pLabels, personAges, advisorName: aName, firmName: fName } = responseData
    if (client) {
      setClientName(client.name || 'Client')
      if (client.dob) setClientAge(Math.floor((Date.now() - new Date(client.dob).getTime()) / (365.25 * 24 * 3600 * 1000)))
      else if (client.age) setClientAge(Number(client.age))
    }
    setSharedName(sharedPersonName || client?.name || 'Client')
    setSharedAge(sharedPersonAge != null ? Number(sharedPersonAge) : null)
    if (aName) setAdvisorName(aName)
    if (fName) setFirmName(fName)
    const st: 'portfolio'|'payment_summary'|'claims' = sType === 'payment_summary' ? 'payment_summary' : sType === 'claims' ? 'claims' : 'portfolio'
    setShareType(st)
    setIncludedPersons(iPersons || [])
    setStatusOverrides(sOverrides || {})
    setPersonLabels(pLabels || {})
    setClaimsHistory(claimsData || [])
    setClaimsShareData(claimsShare || [])

    // For payment_summary the API already filtered by included_persons; just filter active.
    // Claims links carry no policy data at all — nothing to filter.
    if (st === 'claims') {
      setPolicies([])
    } else if (st === 'payment_summary') {
      setPolicies((all as Policy[]).filter(p => !['Terminated','Surrendered','Matured'].includes(p.status)))
    } else if (person === 'all') {
      const home: Household = { policies: all as Policy[], claims: claimsData || [], labels: pLabels || {}, ages: personAges || {} }
      setHousehold(home)
      showTab('client', home)
    } else {
      const filtered = (all as Policy[]).filter(p => {
        if (!ACTIVE_STATUSES.includes(p.status)) return false
        if (person === 'dependents') return p.person !== 'client' && p.person !== 'spouse'
        return p.person === (person || 'client')
      })
      setPolicies(filtered)
    }
    setStage('unlocked')
  }

  function handleDownloadPDF() {
  window.print()
}
  
  const darkBg: React.CSSProperties = {background:'#1C1A17',display:'flex',alignItems:'center',justifyContent:'center',minHeight:'100vh',fontFamily:'Inter,sans-serif',padding:24}

  if (stage==='loading') return (
    <div style={darkBg}>
      <div style={{textAlign:'center'}}>
        <div style={{width:32,height:32,border:'2px solid #A8834A',borderTopColor:'transparent',borderRadius:'50%',animation:'spin 0.8s linear infinite',margin:'0 auto 16px'}}/>
        <div style={{fontSize:11,letterSpacing:'0.15em',textTransform:'uppercase',color:'rgba(168,131,74,0.7)'}}>Loading</div>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  if (stage==='notfound') return (
    <div style={darkBg}>
      <div style={{textAlign:'center'}}>
        <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:28,fontWeight:300,color:'#F0EDE8',marginBottom:12}}>Link Not Found</div>
        <div style={{fontSize:13,color:'rgba(255,255,255,0.4)'}}>This link does not exist or has been removed.</div>
      </div>
    </div>
  )

  if (stage==='expired') return (
    <div style={darkBg}>
      <div style={{textAlign:'center'}}>
        <div style={{fontSize:11,letterSpacing:'0.2em',textTransform:'uppercase',color:'rgba(168,131,74,0.7)',marginBottom:12}}>{firmName}</div>
        <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:28,fontWeight:300,color:'#F0EDE8',marginBottom:12}}>Link Expired</div>
        <div style={{fontSize:13,color:'rgba(255,255,255,0.4)',maxWidth:320,lineHeight:1.6}}>This document link has expired. Please contact your financial advisor for a new link.</div>
      </div>
    </div>
  )

  if (stage==='gate') return (
    <PasswordGate hint={hint} onUnlock={handleUnlock} wrongPw={wrongPw} firm={firmName}/>
  )

  // Builds the payment-summary display title from which persons were actually
  // included in the share, instead of always showing the client's name.
  function paymentShareTitleName(): string {
    const included = includedPersons
    const hasClient = included.includes('client')
    const hasSpouse = included.includes('spouse')
    const hasDependents = included.some(k => k.startsWith('child_'))
    const cName = personLabels.client || clientName
    const sName = personLabels.spouse || 'Spouse'

    if (hasClient && hasSpouse && hasDependents) return `${cName}, ${sName} & Family`
    if (hasClient && hasSpouse) return `${cName} & ${sName}`
    if (hasClient && hasDependents) return `${cName} & Dependent(s)`
    if (hasSpouse && hasDependents) return `${sName} & Dependent(s)`
    if (hasClient) return cName
    if (hasSpouse) return sName
    if (hasDependents) return 'Dependent(s)'
    return cName // fallback — should not happen since at least one must be selected
  }

  // ── FINANCIAL PLAN SHARE VIEW ──────────────────────────────────────────────
  if (shareType === 'financial_plan' && planSnapshot) {
    return (
      <div style={{ background: '#F5F3EE', minHeight: '100vh', padding: '32px 16px' }}>
        <div style={{ maxWidth: 880, margin: '0 auto' }}>
          <FinancialPlanView plan={planSnapshot} />
        </div>
      </div>
    )
  }

  // ── CLAIMS SHARE VIEW ───────────────────────────────────────────────────────
  if (shareType === 'claims') {
    const SECTION_LABEL: Record<'pre'|'in'|'post', string> = { pre: 'Pre-Hospitalisation', in: 'Inpatient / Surgery', post: 'Post-Hospitalisation' }
    const SECTION_SUB: Record<'pre'|'in'|'post', string> = { pre: 'Outpatient claims before admission', in: 'Hospitalisation & surgery claims', post: 'Follow-up outpatient claims' }
    const fmtItemDate = (d: string) => d ? new Date(d).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}) : '—'
    return (
      <div style={{ background:'#F5F3EE', minHeight:'100vh', fontFamily:'Inter,sans-serif', padding:'32px 16px' }}>
        <style>{`
          @media print { @page{size:A4 portrait;margin:1.2cm} *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important} .no-print{display:none!important} body{background:white!important} }
        `}</style>
        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <div className="no-print" style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20}}>
            <div style={{fontSize:11,letterSpacing:'0.2em',textTransform:'uppercase',color:'#A8834A'}}>{firmName}</div>
            <button onClick={handleDownloadPDF} style={{padding:'8px 16px',background:'#1C1A17',color:'#fff',border:'none',fontSize:12,cursor:'pointer'}}>Download PDF</button>
          </div>
          <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:28,fontWeight:300,color:'#1C1A17',marginBottom:4}}>Claims Summary</div>
          <div style={{fontSize:13,color:'#888',marginBottom:28}}>{clientName}{advisorName ? ` · Prepared by ${advisorName}` : ''}</div>

          {claimsShareData.length === 0 && (
            <div style={{padding:40,textAlign:'center',color:'#888',background:'white',border:'1px solid #E0DDD6'}}>No claims to show.</div>
          )}

          {claimsShareData.map((c: any) => (
            <div key={c.id} style={{background:'white',border:'1px solid #E0DDD6',marginBottom:24,padding:'24px 22px'}}>
              <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:22,color:'#1C1A17',marginTop:4}}>{c.life_assured_label}{c.opened_date ? ` — ${new Date(c.opened_date).getFullYear()}` : ''}</div>
              <div style={{display:'flex',gap:24,marginTop:14,paddingTop:14,borderTop:'1px solid #ECEAE4',flexWrap:'wrap' as const}}>
                <div>
                  <div style={{fontSize:9,letterSpacing:'0.1em',textTransform:'uppercase',color:'#888',fontWeight:700}}>Total Claimed</div>
                  <div style={{fontFamily:'DM Mono,monospace',fontSize:20,color:'#1C1A17',marginTop:4}}>{fmt(c.total_claimed)}</div>
                </div>
                <div>
                  <div style={{fontSize:9,letterSpacing:'0.1em',textTransform:'uppercase',color:'#888',fontWeight:700}}>Approved</div>
                  <div style={{fontFamily:'DM Mono,monospace',fontSize:20,color:'#2D5A4E',marginTop:4}}>{fmt(c.total_approved)}</div>
                </div>
                <div>
                  <div style={{fontSize:9,letterSpacing:'0.1em',textTransform:'uppercase',color:'#888',fontWeight:700}}>Status</div>
                  <div style={{fontSize:12,color:'#1C1A17',marginTop:6}}>{c.resolved_count} resolved · {c.pending_count} pending</div>
                </div>
              </div>

              {(['pre','in','post'] as const).map(sec => {
                const items = c.sections?.[sec] || []
                return (
                  <div key={sec} style={{marginTop:20}}>
                    <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:15,color:'#1C1A17'}}>{SECTION_LABEL[sec]} <span style={{fontSize:11,color:'#AAA',fontFamily:'Inter,sans-serif'}}>{items.length}</span></div>
                    <div style={{fontSize:9,letterSpacing:'0.06em',textTransform:'uppercase',color:'#AAA',fontWeight:600,marginBottom:8}}>{SECTION_SUB[sec]}</div>
                    {items.length === 0 ? (
                      <div style={{padding:12,textAlign:'center',color:'#AAA',fontSize:11.5,fontStyle:'italic',border:'1px solid #F0EDE8'}}>No line items yet.</div>
                    ) : (
                      <div style={{display:'flex',flexDirection:'column',gap:6}}>
                        {items.map((it: any) => (
                          <div key={it.id} style={{border:'1px solid #ECEAE4',padding:'10px 12px',display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12}}>
                            <div style={{minWidth:0}}>
                              <div style={{display:'flex',gap:6,marginBottom:4,flexWrap:'wrap' as const}}>
                                {it.type && <span style={{fontSize:9,fontWeight:700,letterSpacing:'0.04em',textTransform:'uppercase',color:'#166534',background:'#DCFCE7',padding:'2px 7px',borderRadius:5}}>{it.type}</span>}
                                <span style={{fontSize:9,fontWeight:700,letterSpacing:'0.04em',textTransform:'uppercase',color:'#888',background:'#F0EDE8',padding:'2px 7px',borderRadius:5}}>{it.panel_status==='panel'?'Panel':'Non-Panel'}</span>
                              </div>
                              <div style={{fontSize:13,color:'#1C1A17',fontWeight:600}}>{it.description || '—'}</div>
                              <div style={{fontSize:11,color:'#AAA',marginTop:2}}>{it.invoice_no ? `${it.invoice_no} · ` : ''}{fmtItemDate(it.date_from)}</div>
                            </div>
                            <div style={{textAlign:'right',flexShrink:0}}>
                              <div style={{fontFamily:'DM Mono,monospace',fontSize:14,color:'#1C1A17'}}>{fmt(it.amount_claimed)}</div>
                              {it.approved ? (
                                <div style={{fontSize:11,color:'#2D5A4E',fontWeight:600,marginTop:2}}>Approved {fmt(it.amount_approved)}</div>
                              ) : (
                                <div style={{fontSize:11,color:'#92400E',fontWeight:600,marginTop:2}}>Pending</div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    )
  }

  // ── PAYMENT SUMMARY SHARE VIEW ─────────────────────────────────────────────
  if (shareType === 'payment_summary') {
    // Helpers for renewal date + status (duplicated here to keep share page self-contained)
    const computeRenewalDate = (p: Policy): Date | null => {
      if (!p.inceptionDate || p.frequency === 'Single') return null
      const start = new Date(p.inceptionDate)
      if (isNaN(start.getTime())) return null
      const today = new Date()

      // Was: anchored every frequency to "this calendar year's month/day",
      // wrong for Monthly/Quarterly/Semi-Annual (see protection/page.tsx for
      // full explanation). Fix: step forward from inception in calendar-month
      // increments per the policy's actual frequency.
      const periodMonths: Record<string, number> = { Annual: 12, 'Semi-Annual': 6, Quarterly: 3, Monthly: 1 }
      const months = periodMonths[p.frequency] || 12
      const periodAgo = new Date(today)
      periodAgo.setMonth(periodAgo.getMonth() - months)
      const monthsElapsed = (today.getFullYear() - start.getFullYear()) * 12 + (today.getMonth() - start.getMonth())
      const jump = Math.max(0, Math.floor(monthsElapsed / months) - 2)
      let next = new Date(start)
      next.setMonth(next.getMonth() + jump * months)
      let guard = 0
      while (next.getTime() < periodAgo.getTime() && guard++ < 1000) next.setMonth(next.getMonth() + months)
      return next
    }
    const getStatus = (p: Policy): { label: string; color: string; bg: string } => {
      if (p.frequency === 'Single') return { label: 'Single Premium', color: '#888', bg: '#F5F5F5' }
      const renewal = computeRenewalDate(p)
      if (!renewal) return { label: '—', color: '#AAA', bg: '#FAFAFA' }
      const diffDays = (renewal.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      if (diffDays >= 0 && diffDays <= 30) return { label: 'Upcoming Renewal', color: '#92400E', bg: '#FEF3C7' }
      if (diffDays > 30) {
        const yr = renewal.getFullYear()
        return { label: `Paid for ${yr - 1}/${String(yr).slice(-2)}`, color: '#166534', bg: '#DCFCE7' }
      }
      // Overdue (within or beyond grace period). Active/in-force policies are
      // treated as paid — "Reinstated" is manual-override-only, not auto-derived.
      // Renewal date has passed, so the policy has rolled into the next cycle.
      if (['In-Force','Premium Holiday'].includes(p.status)) {
        const yr = renewal.getFullYear()
        return { label: `Paid for ${yr}/${String(yr + 1).slice(-2)}`, color: '#166534', bg: '#DCFCE7' }
      }
      if (diffDays >= -30) return { label: 'Missed Premium', color: '#9A3412', bg: '#FEE2E2' }
      return { label: 'Lapsed', color: '#7F1D1D', bg: '#FEE2E2' }
    }
    const fmtRenewal = (p: Policy): string => {
      const d = computeRenewalDate(p)
      if (!d) return '—'
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    }
    // Advisor-set manual overrides take precedence over the auto-derived status
    const STATUS_COLORS: Record<string, { color: string; bg: string }> = {
      'Upcoming Renewal': { color: '#92400E', bg: '#FEF3C7' },
      'Paid':             { color: '#166534', bg: '#DCFCE7' },
      'Missed Premium':   { color: '#9A3412', bg: '#FEE2E2' },
      'Lapsed':           { color: '#7F1D1D', bg: '#FEE2E2' },
      'Reinstated':       { color: '#1D4ED8', bg: '#DBEAFE' },
      'Single Premium':   { color: '#888',    bg: '#F5F5F5' },
    }
    const getDisplayStatus = (p: Policy): { label: string; color: string; bg: string } => {
      const override = statusOverrides[p.id]
      if (override) {
        const c = STATUS_COLORS[override] || { color: '#888', bg: '#F5F5F5' }
        return { label: override, ...c }
      }
      return getStatus(p)
    }
    const fmtP = (n: number) => n > 0 ? `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'
    // Group by the resolved person key (client/spouse/child_<id>), falling back to the
    // frozen life-assured text only for legacy policies that predate the person key.
    // This is what keeps one person's policies together even if their name was
    // corrected after some of their policies were entered.
    const groupKeyOf = (p: Policy) => p.person || p.lifeAssured || '—'
    const groups = Array.from(new Set(policies.map(groupKeyOf)))
      .map(gk => {
        const grpPols = policies.filter(p => groupKeyOf(p) === gk)
        return { key: gk, la: personLabels[gk] || grpPols[0]?.lifeAssured || gk, policies: grpPols }
      })
    const colH: React.CSSProperties = { padding:'8px 12px', textAlign:'left', fontSize:9, letterSpacing:'0.1em', textTransform:'uppercase', color:'#888', fontWeight:500, background:'#FAFAF8', borderBottom:'1px solid #E0DDD6', whiteSpace:'nowrap' }
    const colD: React.CSSProperties = { padding:'10px 12px', fontSize:11, color:'#1C1A17', verticalAlign:'middle', borderBottom:'0.5px solid #ECEAE4', whiteSpace:'nowrap' }
    return (
      <div style={{ background:'#F5F3EE', minHeight:'100vh', fontFamily:'Inter,sans-serif' }}>
        <style>{`
          @media print { @page{size:A4 landscape;margin:1.2cm 1.5cm} *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important} .no-print{display:none!important} body{background:white!important} }
          .ps-table { display: table; width: 100%; }
          .ps-cards { display: none !important; }
          @media (max-width: 700px) {
            .ps-table { display: none !important; }
            .ps-cards { display: block !important; }
            .ps-nav-title { display: none !important; }
            .ps-hero { padding: 16px 20px !important; flex-direction: column !important; gap: 8px !important; align-items: flex-start !important; }
            .ps-hero-prem { text-align: left !important; }
            .ps-body { padding: 20px 16px !important; }
            .ps-footer { padding: 16px 20px !important; flex-direction: column !important; gap: 4px !important; }
          }
        `}</style>
        {/* Sticky nav */}
        <div className="no-print" style={{ position:'sticky', top:0, zIndex:100, background:'#1C1A17', padding:'10px 20px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            <div style={{ fontSize:10, letterSpacing:'0.15em', textTransform:'uppercase', color:'rgba(168,131,74,0.7)', flexShrink:0 }}>{firmName}</div>
            <div className="ps-nav-title" style={{ width:1, height:14, background:'rgba(255,255,255,0.15)', flexShrink:0 }} />
            <div className="ps-nav-title" style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:15, fontWeight:300, color:'#F0EDE8', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
              Payment Summary {year} — {paymentShareTitleName()}
            </div>
          </div>
          <button onClick={()=>window.print()} style={{ padding:'8px 16px', background:'#A8834A', color:'white', border:'none', cursor:'pointer', fontSize:11, letterSpacing:'0.1em', textTransform:'uppercase', fontFamily:'Inter,sans-serif', fontWeight:500, flexShrink:0 }}>
            PDF
          </button>
        </div>
        {/* Hero */}
        <div className="ps-hero" style={{ background:'#1C1A17', padding:'24px 40px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <div style={{ fontSize:10, letterSpacing:'0.18em', textTransform:'uppercase', color:'rgba(168,131,74,0.7)', marginBottom:6 }}>{firmName} · Wealth Protection</div>
            <div style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:24, fontWeight:300, color:'#F0EDE8' }}>Payment Summary {year}</div>
            <div style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:18, fontWeight:300, color:'rgba(240,237,232,0.7)', marginTop:2 }}>{paymentShareTitleName()}</div>
          </div>
          <div className="ps-hero-prem" style={{ textAlign:'right' }}>
            <div style={{ fontSize:10, color:'rgba(255,255,255,0.3)', marginBottom:2 }}>Total Annual Premium</div>
            <div style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:24, fontWeight:300, color:'#C4A464' }}>{fmt(policies.reduce((s,p)=>s+annualPrem(p),0))}</div>
          </div>
        </div>
        {/* Content */}
        <div className="ps-body" style={{ padding:'32px 40px', display:'flex', flexDirection:'column', gap:32 }}>
          {groups.map(({ key, la, policies: grpPols }) => (
            <div key={key}>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:12 }}>
                <div style={{ width:3, height:18, background:'#c8a96e', borderRadius:2, flexShrink:0 }} />
                <div style={{ fontFamily:'Cormorant Garamond,Georgia,serif', fontSize:18, color:'#1C1A17', fontWeight:600 }}>{la}</div>
                <div style={{ fontSize:11, color:'#888', marginLeft:4 }}>{grpPols.length} {grpPols.length===1?'policy':'policies'}</div>
              </div>

              {/* Desktop table */}
              <div className="ps-table" style={{ background:'white', border:'0.5px solid #E0DDD6', borderRadius:12, overflow:'hidden' }}>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%', borderCollapse:'collapse', minWidth:640 }}>
                    <thead>
                      <tr>
                        <th style={colH}>Policy No</th>
                        <th style={colH}>Product Name</th>
                        <th style={colH}>Renewal Date</th>
                        <th style={{...colH,textAlign:'right'}}>Prem (MS)</th>
                        <th style={{...colH,textAlign:'right'}}>Prem (Cash)</th>
                        <th style={colH}>Mode</th>
                        <th style={colH}>Freq.</th>
                        <th style={colH}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grpPols.map((p,i) => {
                        const s = getDisplayStatus(p)
                        return (
                          <tr key={p.id} style={{ background: i%2===0?'white':'#FAFAF8' }}>
                            <td style={{...colD,fontFamily:'DM Mono,monospace',fontSize:10,color:'#555'}}>{p.policyNo||'—'}</td>
                            <td style={colD}>
                              <div style={{fontWeight:500}}>{p.productName||p.companyName||'—'}</div>
                              {p.companyName&&p.productName&&<div style={{fontSize:10,color:'#AAA'}}>{p.companyName}</div>}
                            </td>
                            <td style={{...colD,fontFamily:'DM Mono,monospace',fontSize:10}}>{fmtRenewal(p)}</td>
                            <td style={{...colD,textAlign:'right',fontFamily:'DM Mono,monospace',fontSize:10}}>{fmtP(p.premiumMedisave)}</td>
                            <td style={{...colD,textAlign:'right',fontFamily:'DM Mono,monospace',fontSize:10}}>{fmtP(p.isUSD?(p.premiumCash||0)*(p.fxRate||1.35):(p.premiumCash||0))}</td>
                            <td style={{...colD,fontSize:10,color:'#555'}}>{p.premiumMode||'—'}</td>
                            <td style={{...colD,fontSize:10,color:'#555'}}>{p.frequency||'—'}</td>
                            <td style={colD}>
                              <span style={{ display:'inline-block', padding:'2px 8px', borderRadius:20, fontSize:9, fontWeight:600, color:s.color, background:s.bg, whiteSpace:'nowrap' }}>{s.label}</span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile cards */}
              <div className="ps-cards" style={{ display:'flex', flexDirection:'column', gap:10 }}>
                {grpPols.map((p) => {
                  const s = getDisplayStatus(p)
                  return (
                    <div key={p.id} style={{ background:'white', border:'0.5px solid #E0DDD6', borderRadius:10, padding:'14px 16px' }}>
                      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:10 }}>
                        <div>
                          <div style={{ fontWeight:600, fontSize:13, color:'#1C1A17' }}>{p.productName||p.companyName||'—'}</div>
                          {p.companyName&&p.productName&&<div style={{ fontSize:11, color:'#AAA', marginTop:1 }}>{p.companyName}</div>}
                          {p.policyNo&&<div style={{ fontSize:10, color:'#999', fontFamily:'DM Mono,monospace', marginTop:2 }}>{p.policyNo}</div>}
                        </div>
                        <span style={{ display:'inline-block', padding:'3px 9px', borderRadius:20, fontSize:10, fontWeight:600, color:s.color, background:s.bg, whiteSpace:'nowrap', flexShrink:0, marginLeft:8 }}>{s.label}</span>
                      </div>
                      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'6px 16px' }}>
                        {[
                          ['Renewal Date', fmtRenewal(p)],
                          ['Frequency', p.frequency||'—'],
                          ['Prem (Medisave)', fmtP(p.premiumMedisave)],
                          ['Prem (Cash)', fmtP(p.isUSD?(p.premiumCash||0)*(p.fxRate||1.35):(p.premiumCash||0))],
                          ['Payment Mode', p.premiumMode||'—'],
                        ].map(([label, value]) => (
                          <div key={label}>
                            <div style={{ fontSize:9, letterSpacing:'0.08em', textTransform:'uppercase', color:'#AAA', marginBottom:1 }}>{label}</div>
                            <div style={{ fontSize:12, color:'#1C1A17', fontFamily: label.includes('Prem')||label==='Renewal Date' ? 'DM Mono,monospace' : 'inherit' }}>{value}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        {/* Footer */}
        <div className="ps-footer" style={{ background:'#1C1A17', padding:'20px 40px', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div style={{ fontSize:10, color:'rgba(255,255,255,0.3)' }}>This document is confidential and prepared solely for {paymentShareTitleName()}. © {year} {firmName}.</div>
          <div style={{ fontSize:10, color:'rgba(168,131,74,0.6)' }}>{advisorName ? `${advisorName} · ${firmName}` : firmName}</div>
        </div>
      </div>
    )
  }

  // ── PORTFOLIO SHARE VIEW ────────────────────────────────────────────────────
  const catBuckets = [
    {code:'medical',  label:'Medical Insurance',                  accent:'#7A9CBF',hint:'Hospitalisation & surgical coverage'},
    {code:'ltc',      label:'Long Term Disability Care Insurance', accent:'#9B7BAA',hint:'Disability income & long-term care'},
    {code:'general',  label:'General Insurance',                  accent:'#8A9A7E',hint:'Personal accident · travel · maid'},
    {code:'life',     label:'Core Protection',                    accent:'#c8a96e',hint:'Life · WL · Term · UL · IUL · VUL'},
    {code:'endowment',label:'Wealth Accumulation Portfolio',       accent:'#B8956A',hint:'Endowment · Annuity · Investments · ILP'},
  ]

  const totalPrem = policies.reduce((s,p)=>s+annualPrem(p),0)
  const totalPremSplit = policies.reduce((s,p)=>{ const sp=annualPremSplit(p); return {cash:s.cash+sp.cash, medisave:s.medisave+sp.medisave} }, {cash:0, medisave:0})
  const lifePols = policies.filter(p=>p.categoryCode==='life')
  const totDeath = lifePols.reduce((s,p)=>s+toSGD(getMultiplied(p,'baseDeath'),p),0)
  const totTPD   = lifePols.reduce((s,p)=>s+toSGD(getMultiplied(p,'baseTPD'),p),0)
  const totAdvCI = lifePols.reduce((s,p)=>s+toSGD(getMultiplied(p,'baseAdvCI'),p),0)
  const totEarCI = lifePols.reduce((s,p)=>s+toSGD(getMultiplied(p,'baseEarlyCI'),p),0)

  const hero = (title: string): React.CSSProperties => ({
    background:'#1C1A17',padding:'16px 40px',
    display:'flex',justifyContent:'space-between',alignItems:'center',
  })
  const pageBody: React.CSSProperties = {
  background:'white',padding:'32px 40px',
  fontFamily:'Inter,sans-serif',color:'#1C1A17',
  width:'100%',boxSizing:'border-box' as const,
}

  function CatSection({ cat }: { cat: typeof catBuckets[0] }) {
    const catPols = policies.filter(p=>p.categoryCode===cat.code)
    const catPrem = catPols.reduce((s,p)=>s+annualPrem(p),0)
    return (
      <div style={{marginBottom:28}}>
        <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:8,paddingBottom:8,borderBottom:`0.5px solid ${cat.accent}44`,flexWrap:'wrap'}}>
          <div style={{width:3,height:16,background:cat.accent,flexShrink:0}}/>
          <span style={{fontSize:11,fontWeight:600,color:cat.accent,letterSpacing:'0.06em'}}>{cat.label.toUpperCase()}</span>
          <span className="pf-cat-hint" style={{fontSize:10,color:'#888',borderLeft:'0.5px solid #E0DDD6',paddingLeft:10}}>{cat.hint}</span>
          {catPrem>0&&<span style={{marginLeft:'auto',fontSize:10,color:'#888',fontFamily:'DM Mono,monospace'}}>{fmt(catPrem)}/yr</span>}
        </div>
        {catPols.length===0
          ? <div style={{padding:'12px 0',fontSize:12,color:'#bbb',fontStyle:'italic'}}>No policies recorded in this category.</div>
          : <ROPolicyTable policies={catPols} cat={cat.code}/>
        }
        <RemarksBox policies={catPols} cat={cat.code}/>
      </div>
    )
  }

  return (
    <div style={{background:'#F5F3EE',minHeight:'100vh',fontFamily:'Inter,sans-serif'}}>
     <style>{`
  @media print {
    @page {
      size: A4 landscape;
      margin: 1.2cm 1.5cm;
    }
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .no-print {
      display: none !important;
    }
    .print-break-before {
      page-break-before: always !important;
      break-before: page !important;
    }
    body {
      background: white !important;
    }
  }
  .pf-table { display: table; width: 100%; }
  .pf-cards { display: none !important; }
  .pf-kpi-grid { grid-template-columns: repeat(6,1fr); }
  .pf-main-grid { grid-template-columns: 1fr 320px; }
  @media (max-width: 800px) {
    .pf-table { display: none !important; }
    .pf-cards { display: block !important; }
    .pf-nav-title { display: none !important; }
    .pf-hero { padding: 16px 20px !important; flex-direction: column !important; gap: 8px !important; align-items: flex-start !important; }
    .pf-hero-prem { text-align: left !important; }
    .pf-body { padding: 20px 16px !important; }
    .pf-kpi-grid { grid-template-columns: repeat(2,1fr) !important; }
    .pf-main-grid { grid-template-columns: 1fr !important; }
    .pf-footer { padding: 16px 20px !important; flex-direction: column !important; gap: 4px !important; align-items: flex-start !important; }
    .pf-cat-hint { display: none !important; }
  }
`}</style>

      {/* Sticky nav */}
     <div className="no-print" style={{position:'sticky',top:0,zIndex:100,background:'#1C1A17',padding:'10px 20px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div style={{display:'flex',alignItems:'center',gap:12,minWidth:0}}>
          <div style={{fontSize:10,letterSpacing:'0.15em',textTransform:'uppercase',color:'rgba(168,131,74,0.7)',flexShrink:0}}>{firmName}</div>
          <div className="pf-nav-title" style={{width:1,height:14,background:'rgba(255,255,255,0.15)',flexShrink:0}}/>
          <div className="pf-nav-title" style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:16,fontWeight:300,color:'#F0EDE8',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
            Portfolio Summary {year} — {sharedName}
          </div>
        </div>
        <button onClick={handleDownloadPDF} style={{
          padding:'8px 16px',background:'#A8834A',color:'white',border:'none',
          cursor:'pointer',fontSize:11,letterSpacing:'0.1em',textTransform:'uppercase',
          fontFamily:'Inter,sans-serif',fontWeight:500,flexShrink:0,
        }}>
          Download PDF
        </button>
      </div>

      {household && (
        <div className="no-print" role="tablist" style={{display:'flex',gap:4,overflowX:'auto',background:'white',borderBottom:'0.5px solid #E0DDD6',padding:'0 20px'}}>
          {tabsFor(household.labels).map(t => (
            <button key={t.key} role="tab" aria-selected={tab===t.key} onClick={()=>showTab(t.key, household)}
              style={{padding:'14px 16px',background:'none',border:'none',borderBottom:`2px solid ${tab===t.key?'#A8834A':'transparent'}`,
                color:tab===t.key?'#1C1A17':'#888',fontSize:12,fontWeight:tab===t.key?600:400,cursor:'pointer',whiteSpace:'nowrap',fontFamily:'Inter,sans-serif'}}>
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* PAGE 1 */}
      <div key={tab} ref={page1Ref}>
        <div className="pf-hero" style={hero('')}>
          <div>
            <div style={{fontSize:10,letterSpacing:'0.18em',textTransform:'uppercase',color:'rgba(168,131,74,0.7)',marginBottom:6}}>{firmName} · Wealth Protection</div>
            <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:28,fontWeight:300,color:'#F0EDE8'}}>Portfolio Summary {year} — {sharedName}</div>
            <div style={{fontSize:11,color:'rgba(255,255,255,0.35)',marginTop:4}}>{advisorName ? `Prepared by ${advisorName}` : ''}</div>
          </div>
          <div className="pf-hero-prem" style={{textAlign:'right'}}>
            <div style={{fontSize:10,color:'rgba(255,255,255,0.3)',marginBottom:2}}>Total Annual Premium</div>
            <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:26,fontWeight:300,color:'#C4A464'}}>{fmt(totalPrem)}</div>
            {(totalPremSplit.cash>0||totalPremSplit.medisave>0) && (
              <div style={{fontFamily:'DM Mono,monospace',fontSize:10,color:'rgba(255,255,255,0.4)',marginTop:4}}>
                {totalPremSplit.cash>0&&<>Cash/Credit Card {fmt(totalPremSplit.cash)}</>}
                {totalPremSplit.cash>0&&totalPremSplit.medisave>0&&<> · </>}
                {totalPremSplit.medisave>0&&<>Medisave/Non-Cash {fmt(totalPremSplit.medisave)}</>}
              </div>
            )}
          </div>
        </div>
        <div className="pf-body" style={{...pageBody,paddingTop:24}}>
          <div className="pf-kpi-grid" style={{display:'grid',gap:12,marginBottom:24}}>
            {[
              {label:'Death Benefit',value:totDeath},
              {label:'TPD Benefit',value:totTPD},
              {label:'Late Stage CI',value:totAdvCI},
              {label:'Early Stage CI',value:totEarCI},
              {label:'Cash/Credit Card',value:totalPremSplit.cash,gold:true},
              {label:'Medisave/Non-Cash',value:totalPremSplit.medisave,teal:true},
            ].map(k=>(
              <div key={k.label} style={{background:'white',border:'0.5px solid #E0DDD6',borderRadius:12,padding:'16px 18px',position:'relative',overflow:'hidden'}}>
                {(k.gold||k.teal)&&<div style={{position:'absolute',top:0,left:0,right:0,height:3,background:k.gold?'#A8834A':'#5E8A80'}}/>}
                <div style={{fontSize:9,letterSpacing:'0.1em',textTransform:'uppercase',color:'#888',marginBottom:8,marginTop:(k.gold||k.teal)?4:0}}>{k.label}</div>
                <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:(k.gold||k.teal)?24:22,fontWeight:300,color:k.gold?'#A8834A':k.teal?'#5E8A80':'#1A1A1A'}}>{fmt(k.value)}</div>
              </div>
            ))}
          </div>
          <div className="pf-main-grid" style={{display:'grid',gap:16}}>
            {sharedAge != null
              ? <CoverageTimeline policies={lifePols} personAge={sharedAge} personName={sharedName}/>
              : <div style={{background:'white',border:'0.5px solid #E0DDD6',borderRadius:12,padding:'18px 20px',display:'flex',alignItems:'center',justifyContent:'center',color:'#888',fontSize:12,fontStyle:'italic'}}>
                  Coverage Timeline isn't shown when policies span multiple dependents.
                </div>}
            <PremiumSchedule policies={policies}/>
          </div>
          <div style={{marginTop:16,fontSize:10,color:'#aaa',fontStyle:'italic',textAlign:'center'}}>
            This overview should be read with the full portfolio details below. Please consult your Financial Advisor for more information.
          </div>
        </div>
      </div>

      {/* ONE PAGE PER CATEGORY — only rendered if category has policies */}
        {catBuckets.map(cat => {
          const catPols = policies.filter(p => p.categoryCode === cat.code)
          if (catPols.length === 0) return null
          return (
            <div key={`${tab}-${cat.code}`} className="print-break-before">
              <div className="pf-hero" style={hero('')}>
                <div>
                  <div style={{fontSize:9,letterSpacing:'0.16em',textTransform:'uppercase',color:'rgba(168,131,74,0.7)',marginBottom:3}}>{firmName} · Wealth Protection</div>
                  <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:20,fontWeight:300,color:'#F0EDE8'}}>{cat.label} · {sharedName}</div>
                </div>
                <div style={{fontSize:10,color:'rgba(255,255,255,0.3)'}}>{advisorName ? `Prepared by ${advisorName}` : ''}</div>
              </div>
              <div className="pf-body" style={pageBody}>
                <CatSection cat={cat}/>
              </div>
            </div>
          )
        })}

      {/* CLAIMS HISTORY — lifetime record, not filtered by policy year */}
      {shareType === 'portfolio' && claimsHistory.length > 0 && (
        <div className="print-break-before">
          <div className="pf-hero" style={hero('')}>
            <div>
              <div style={{fontSize:9,letterSpacing:'0.16em',textTransform:'uppercase',color:'rgba(168,131,74,0.7)',marginBottom:3}}>{firmName} · Wealth Protection</div>
              <div style={{fontFamily:'Cormorant Garamond,Georgia,serif',fontSize:20,fontWeight:300,color:'#F0EDE8'}}>Claims History · {sharedName}</div>
            </div>
            <div style={{fontSize:10,color:'rgba(255,255,255,0.3)'}}>{advisorName ? `Prepared by ${advisorName}` : ''}</div>
          </div>
          <div className="pf-body" style={pageBody}>
            <div style={{fontSize:11,color:'#888',marginBottom:16,fontStyle:'italic'}}>Every claim on file, across all years — not limited to the current policy year.</div>
            <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
              <thead>
                <tr style={{borderBottom:'0.5px solid #E0DDD6'}}>
                  <th style={{textAlign:'left',padding:'8px 6px',color:'#888',fontWeight:600,fontSize:10,letterSpacing:'0.05em',textTransform:'uppercase'}}>Opened</th>
                  <th style={{textAlign:'left',padding:'8px 6px',color:'#888',fontWeight:600,fontSize:10,letterSpacing:'0.05em',textTransform:'uppercase'}}>Claim</th>
                  <th style={{textAlign:'left',padding:'8px 6px',color:'#888',fontWeight:600,fontSize:10,letterSpacing:'0.05em',textTransform:'uppercase'}}>Life Assured</th>
                  <th style={{textAlign:'right',padding:'8px 6px',color:'#888',fontWeight:600,fontSize:10,letterSpacing:'0.05em',textTransform:'uppercase'}}>Claimed</th>
                  <th style={{textAlign:'right',padding:'8px 6px',color:'#888',fontWeight:600,fontSize:10,letterSpacing:'0.05em',textTransform:'uppercase'}}>Approved</th>
                </tr>
              </thead>
              <tbody>
                {claimsHistory.map((c: any) => (
                  <tr key={c.id} style={{borderBottom:'0.5px solid #F0EEE9'}}>
                    <td style={{padding:'10px 6px',fontFamily:'DM Mono,monospace',color:'#555'}}>{formatDate(c.opened_date)}</td>
                    <td style={{padding:'10px 6px',color:'#1A1A1A'}}>{c.label || 'Claim'}</td>
                    <td style={{padding:'10px 6px',color:'#555'}}>{personLabels[c.life_assured_person] || c.life_assured_person}</td>
                    <td style={{padding:'10px 6px',textAlign:'right',fontFamily:'DM Mono,monospace',color:'#1A1A1A'}}>{fmt(c.total_claimed)}</td>
                    <td style={{padding:'10px 6px',textAlign:'right',fontFamily:'DM Mono,monospace',color:'#A8834A'}}>{fmt(c.total_approved)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="pf-footer" style={{background:'#1C1A17',padding:'20px 40px',display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div style={{fontSize:10,color:'rgba(255,255,255,0.3)'}}>
          This document is confidential and prepared solely for {sharedName}. © {year} {firmName}.
        </div>
        <div style={{fontSize:10,color:'rgba(168,131,74,0.6)'}}>{advisorName ? `${advisorName} · ${firmName}` : firmName}</div>
      </div>
    </div>
  )
}