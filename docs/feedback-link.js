// どの画面にも「感想を送る」を出す。どの画面から来たかだけを渡す（旅行の内容は渡さない）。
{const page=/create/.test(location.pathname)?'create':/schedule/.test(location.pathname)?'schedule':/todo/.test(location.pathname)?'todo':'home';
 const a=document.createElement('a');a.href='feedback.html?from='+page;a.textContent='感想を送る';a.className='feedbackLink';
 const h=document.querySelector('header');if(h){let nav=h.querySelector('nav');if(!nav){nav=document.createElement('nav');h.append(nav)}nav.append(a)}}
