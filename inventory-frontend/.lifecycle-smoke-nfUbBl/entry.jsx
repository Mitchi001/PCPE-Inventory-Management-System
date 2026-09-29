
import React from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import Alerts from '/src/Alerts.jsx';
import '/src/App.css';
const normalOnly = new URLSearchParams(location.search).has('normal');
const fail = new URLSearchParams(location.search).has('fail');
const assets = [
 {asset_id:1,asset_name:'Normal laptop',property_number:'N-1',risk_level:'normal',life_percent:39,useful_life_years:5},
 {asset_id:2,asset_name:'Old printer',property_number:'O-1',risk_level:'replacement_due',life_percent:120,useful_life_years:5},
 {asset_id:3,asset_name:'Damaged chair',property_number:'C-1',risk_level:'critical_condition',life_percent:20,useful_life_years:5,condition_score:75,triggered_rules:['Poor condition']},
 {asset_id:4,asset_name:'Aging desk',property_number:'W-1',risk_level:'near_eol',life_percent:85,useful_life_years:5},
 {asset_id:5,asset_name:'Nearer normal',property_number:'N-2',risk_level:'normal',life_percent:60,useful_life_years:2}
].filter(item => !normalOnly || item.risk_level === 'normal').map(item => ({...item,office_id:1,office_name:'CFMS Office',classification_name:'Equipment',date_added:'2026-09-01'}));
axios.defaults.adapter = async config => {
 if(fail) throw Error('Test load failure');
 return {data:{risk_assets:assets,near_eol_stats:{warning:normalOnly?0:1,critical:normalOnly?0:1,overdue:normalOnly?0:1,est_replacement_value:normalOnly?0:12000,pending_replacements:normalOnly?0:2}},status:200,statusText:'OK',headers:{},config};
};
createRoot(document.getElementById('root')).render(<Alerts userType="Property Custodian" />);
