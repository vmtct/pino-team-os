import styles from "./read-skeleton.module.css";

type Props={label:string; shape?:"line"|"card"|"list"};
export default function TosReadSkeleton({label,shape="list"}:Props){
 return <span role="status" aria-label={label} data-tos-skeleton={shape}
  className={styles.root+" "+styles[shape]}>
  {shape==="line"?<span aria-hidden="true" className={styles.bar}/>:
   Array.from({length:shape==="card"?1:3},(_,index)=>
    <span aria-hidden="true" key={index} className={styles.row}>
     <span className={styles.icon}/>
     <span className={styles.copy}><span className={styles.bar}/><span className={styles.bar}/></span>
    </span>)}
 </span>;
}
