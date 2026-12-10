"""Complete-observation ITT primary ANCOVA. Does not generate or impute data."""
import argparse
import json
from pathlib import Path
import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
from statsmodels.stats.multitest import multipletests

def analyze(bundle):
    cfg, report, records = bundle["config"], bundle["report"], bundle["records"]
    if not report.get("ready_for_complete_data_analysis") or report.get("errors") or report.get("blockers"):
        raise ValueError("Data gate failed")
    if cfg.get("study_status") != "observed" or not cfg.get("ethics_approved") or not cfg.get("protocol_locked"):
        raise ValueError("Observed, approved and locked data required")
    d = pd.DataFrame(records)
    if d.empty or d["participant_id"].duplicated().any():
        raise ValueError("Empty or duplicate participants")
    if d[["baseline_error_pct","week6_error_pct"]].isna().any().any():
        raise ValueError("Missing outcomes require locked missing-data plan; no complete-data claim")
    if not d[["baseline_error_pct","week6_error_pct"]].apply(lambda s: s.between(0,100).all()).all():
        raise ValueError("Invalid percentages")
    if set(d.group) != {"VBT","PBT","CONTROL"}:
        raise ValueError("Three groups required")
    # Team fixed effects only where the team stratum is estimable. Team randomization needs a separate analysis.
    formula = 'week6_error_pct ~ C(group, Treatment(reference="PBT")) + baseline_error_pct'
    if d.team_code.nunique() > 1:
        formula += " + C(team_code)"
    model = smf.ols(formula, data=d, missing="raise")
    if np.linalg.matrix_rank(model.exog) != model.exog.shape[1] or len(d) <= model.exog.shape[1]:
        raise ValueError("Rank-deficient or insufficient design; statistician review required")
    fit = model.fit(cov_type="HC3", use_t=True)
    if not np.isfinite(fit.cov_params().to_numpy()).all():
        raise ValueError("Nonfinite covariance; statistician review required")
    vbt = 'C(group, Treatment(reference="PBT"))[T.VBT]'
    ctl = 'C(group, Treatment(reference="PBT"))[T.CONTROL]'
    def contrast(terms):
        vec = np.array([terms.get(x,0.0) for x in fit.params.index])
        t = fit.t_test(vec)
        ci = np.asarray(t.conf_int(alpha=0.05)).ravel()
        return dict(difference_pp=float(np.asarray(t.effect).ravel()[0]), ci95_low=float(ci[0]), ci95_high=float(ci[1]), p=float(np.asarray(t.pvalue).ravel()[0]))
    primary = contrast({vbt:1})
    secondary = {"VBT-CONTROL":contrast({vbt:1,ctl:-1}),"PBT-CONTROL":contrast({ctl:-1})}
    for key, adj in zip(secondary,multipletests([x["p"] for x in secondary.values()],method="holm")[1]):
        secondary[key]["holm_p"]=float(adj)
    descriptive=[]
    for g,x in d.groupby("group"):
        descriptive.append(dict(group=g,n=len(x),baseline_mean=float(x.baseline_error_pct.mean()),baseline_sd=float(x.baseline_error_pct.std(ddof=1)) if len(x)>1 else None,week6_mean=float(x.week6_error_pct.mean()),week6_sd=float(x.week6_error_pct.std(ddof=1)) if len(x)>1 else None))
    return dict(status="complete_observation_primary_analysis_pending_independent_review",primary_contrast="VBT-PBT",model=formula,n=len(d),residual_df=float(fit.df_resid),group_summary=descriptive,primary=primary,secondary=secondary,notes=["Negative difference favors VBT for the primary contrast.","Secondary confidence intervals are unadjusted; p values Holm-adjusted.","Team fixed effects assume individual randomization; cluster designs require a separate locked model.","Missing-outcome and binomial sensitivity analyses must be completed when applicable; no equivalence or mechanistic inference."])

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("validated_endpoints",type=Path)
    ap.add_argument("aggregate_output",type=Path)
    args=ap.parse_args()
    result=analyze(json.loads(args.validated_endpoints.read_text(encoding="utf-8")))
    args.aggregate_output.parent.mkdir(parents=True,exist_ok=True)
    args.aggregate_output.write_text(json.dumps(result,ensure_ascii=False,indent=2,allow_nan=False)+"\n",encoding="utf-8")
