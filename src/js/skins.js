'use strict';

// ---------------------------------------------------------------------------
// Skins (game/ACCOUNT_PLAN.md「皮肤系统」): preset skins (skins_data.js, loaded when needed) and a premium player's
// skin looked up by name (the room service asks Mojang: skin and arm model, never their cape). Classic (4 px) or slim
// (3 px) arms, the second layer, old 64 x 32 skins turned into 64 x 64 like vanilla; the first-person arm uses the
// skin too. In a room the web players tell each other what they wear (a 'look' message the room service passes on).
// Presets are free; a premium player's skin needs 三连 (Account.has('skin')); keeping a choice needs an account.
// ---------------------------------------------------------------------------


// ---- 与《猫猫激战》同步的内置皮肤预设（原版 9 款企鹅皮肤，内嵌离线可用）----
self.SKIN_PRESETS = [{id:"penguin",name:"企鹅",sub:"初始皮肤 · 每个人一开始都穿它",slim:!1,png:"data:image/png;base64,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"},{id:"pg_ninja",name:"企鹅忍者",sub:"一身黑袍，来无影去无踪",slim:!1,png:"data:image/png;base64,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"},{id:"pg_boy",name:"企鹅男孩",sub:"戴着企鹅帽的男孩",slim:!1,png:"data:image/png;base64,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"},{id:"pg_girl",name:"企鹅女孩",sub:"穿企鹅连体衣的女孩",slim:!1,png:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAFRklEQVR42u1bS2gbRxj+xitZ1tpOIluWG9yVMSKopm7A6eOUQ6GFXlsKpdSHQtoYp6E1McWQSyk+NXbbQ3rxoQR6SEkvTUPbQ0LBUAKF4CR9hLaiNdHDhtjyQ2AsS1rN/j3oEWm9611pJdWS97+M9O/M7M43/3P2XwYDkiSJYIFisRizMn5gYIAAYGVlhZnhV0ptOOTkOOgPqLfDVnfelgAbgDoAEF1cQHRx4XACEF1cANrdQLu7qUBoCRU4EQiQGZ4WMTN+PhqNAgD8fr/mfyukKEpNrbo6TtDzGoXr5t3g1neI/na5+BueV+u2o4VNUQVRBIBp/NbrD0sS8ISvD0QExvbOmclk0N7ennuSfJ9Ha/GaRIpai3nh2VN05+49xte+IgAQfG+zAs8qCJoS0N/nRZ+3B8+fOomdnST+DP2LHz+bLl4feWMSlMnkJhAECIKA/j4vVuPrNZEA9SKGBgdw5+49jL40BwB4evgpSuXvXzqmmrDdoaeX8fVNeL29uP7DLSTiEQy+/Doiv/wMANjeXAYAHOsbhKIoEAQBnPOaiT4AfPjBBN1auA0A+Obb7xkA/P7HgzJgTj4zQmq+JElUiRRoegHOc4Zpbu4TJOIRTFy8hN2jAaDbA3R7sHs0gImLl5CIR7C5Fs6DRjXV+08vz7NEPIJEPKI7Rn29MLYSSdgDwHGfD4qigIHhSI8EAJg8fw7j42eLfcbHz2Ly/DkAwJEeCQwMnHMc9/ks7bp651ydPrg69efUul46hyRJtB8YkiRRmd70ejwAAFmW4XQ6IcsyAODBzetAd3f56O1tjLzyGgAU+zqdTgDAxtZWRfpuZMBOBAL0z9ISM+LpSZMeCLFYbK+JV3eOLr4DCL0A3wCEXjDv+8xoR6+NjeHNq1fL+Fq8as4PjMS7Ui9gJ0P1mNStVhcdnp0LHABiVs/89Oj217PocOWMYiot4/Rb07p9r42NafLN2Ayj3MTIJtTtSGznp79x+soVAMDNM2f27ateaHdnJ7Z3dppfBcLhMMLhcEVjukQRiqKgSxSbVwVCoVAxJiiQLMsIBoOGY8WODiiKgra2NiRTqeZUAZfLZYqnHYZzEAClBrlF03mBLlEEVxRwzsEV3rzvBdLptKYKGFE2my0unJSyM4/mAqAaFeh0u5FKp6EoCogIRARBcBweCUil08jyLDjnYIyBcwWC8D+pQPR+Lmjxj85WP7HDUREAGTmT3/3ckR8RNcQGMFr/ovxOfBMQeh63mqb6cR//c1/qusJSMnKB6XS6Kq9RcIN6J9R6bpCIXgRjcICrc3dCjpdvBY9q8VvlrQ6Z8fnVLlhNVR3PM2bexNLqDGWXpxojk3Y2aANgA9AS9HB+nrR+4zCVyPx64YLphS9MTxf7vnfjBv4KhZgtRma9VJ5awgYMB4NU2jalEUwmk6TemQLPLHFq8vOAUpE0K57DwSA1Wvfbqn2Ptx+JosjUJIpi3RZWuEfdvYDZ107JZJLcbncZb3d3F9WAsB/ohecpSFgBhP1euB5YUhu9QGCIGuEFHPV2T6U7A4tFE2YlshIJqCsAlSy81PgFAkO0tPSQ1eM+NUl/s8tTRKszLZEem0IuuzxFgvMYWP9HrFKRjd6fLtYWgG+A9X/c0Pf/djZoA2ADYN0G1PObIqu1x1Ztgq0C9nmALQE2ALC/G2x2V2YhF3C0ihHUOw8wcqGOVhTrSmKDugBQi/qCRgRnNZGAwmKhUT8QXXx3b42Bqv7APzoLv99fjAYPhA0wSn9pdYa4nIDjyc/ZnhqC0tqCYgvDGoNafIJXjQr8B6M4s2VFZC9mAAAAAElFTkSuQmCC"},{id:"pg_little",name:"小企鹅",sub:"彩色螺旋桨帽，红围巾",slim:!1,png:"data:image/png;base64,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"},{id:"pg_angry",name:"生气企鹅",sub:"气鼓鼓地张着嘴",slim:!1,png:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAEYUlEQVR42u1azWsTQRR/s9uQpN9SpGh7sPRiDbFWKiIEL7YWvFS8qCdvglRKPXj0L/BQEL148CSIF6GXQmx6EUFFsZoSP069RCQV0aZfKZud8ZDsZnb2OzubbMy+S3Z3Zjb7fvPmzZvfewhsZCwxTuh7QRA07bKMNfcIacd/zX1GEGARoM0lBCAEIAQgBCAEoJ0Fsfu8LWKCN8wwxoGKE8Il0O4AdFg1rrz/qF5PnzmtaUu/+6Bez5yd9PUjB48Mk8LPPLJ7VhcAxMIDDMUrBvJjH4PSj17DSju7rq2EEPcfaaQoD+VtLWAscUq9XiIjVQ2MLcJv+T52mXT0dYPY1Qny7h6Mvn3qPwBBkr9Egv6tHQAAKFd/uWyDx0+42waRR9zZJfDtS3O3Qd2fbyyMkEsrver96rUeTfvRe6+RG/7ArdjFBUb8hOKDCHEPaMtvg7Ty3HzAm5cv1Ou9Jze4fjD9biPpHxoFt5EpxhgQqg+EtrcAtLEwoht66G5G1/HcxSu6Z8vTRaD9Bag8oQy5zDxgqVhBOdILiakHIIqiq9gAcXCPdj6lQ4j36B7+uT8FAABbB7Uve3a+1t4XrbzTaCwAQC4zD8VyquZiywC5DMDJmUe+KVp3HBDp1M+gpCgK28brpqp4Zay2TzY9B8VyCsRIVPO8KKUgmzYHgT5pOo0sFctRAGTv63aCCiiSySAj0IyUV35l6QDESNQSBPqYTW9tVo7PiXOsywmK3QM6hVml2T66d1AWwFoDL8fntY8pAPLOb9uBbB8z02dBKZZTkE3P2ZIsrEV4JWIachZgTd+0j4nXF6tKyszsuTltcokD7MzbaR+zJWGlPHvdFEaoniXQUBrLAUBOl4wvUMvSgaNnQXCClj6A9fxm259TEHhKqbQP0Wj8/yBEjGZLeabs5+y+HovF1cCHEI58gN9ixxc0Ok8QZoacdPr18Ko6a4dvP/c0Q1L+saUFRIZvosDkBVjlecguutB6FmC2hoNe/xNKKE2W7c082d7ME2jH7DCteJBBCOsD/J79oFtBaAFhKMzpcJNNz2miPJYBoo/HXWRVwwwLgqBjgWSMAWNsGWwlxycJxjLk1tcQ11C4sDhLhEgMsFQCAIDBO0uIBynC/xjtTXkdAIXFWVJJZcWA/i0szpJ6QODBB1iJV+V94QPos8LydBGiA0Pgpb6AkFqmRxAELkq3nBM0KtBqynHYCRdA5/+VJKtnM0V8qlQ9WwBvbiAIFoB48XpGlR9mFmBUUwA+5f99d4Kfbh3TgWFXP4D3t9X6g+uv+poKgGdaXFHWvH4ALOsPaC/vNr9PSACSo0azbJdAsas/sMvvO839N2wbdFs/4CSxaqUgT2foWxxglTx1m1htmfqARobKgbcAr0ug5fkAr0vAyuR5LgehFc3erC2RnCDJ8UnC5TiMpZIjHoD2/m7qB8zqDAEquf9YzH3uP7e+hhLJifoAUEgQ1TQiMRUQP7kAo4CGVd6sRoAHR/APWsHpHlBfQN4AAAAASUVORK5CYII="},{id:"pg_potato",name:"猫猫企鹅",sub:"花衬衫、草帽，度假中",slim:!1,png:"data:image/png;base64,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"},{id:"pg_guard",name:"守卫",sub:"一身迷彩的企鹅守卫",slim:!1,png:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAQC0lEQVR42u2be3BbdXbHP1eyLcl2bEl2askuxNeOwdcJEJnHYmd3gxS2S5yGxk5ZSMLyCEynExjKstNOZye0sKXsP8DSDKQ7HTa7FPJYgmMIjQOFSEnZ2IEEK4DXCk2cq4TEkomjex3bevih2z9kKXZi/EDOsDvNmdFYj9/93d859zy+52GBKSg7O1ub7PdwODzVFgJp0Kr1t2h2swmAgBqhzlmO19uFJFlp8XQSxYDdMJj4PZaF3TBIIJaFKJYC8NyTOya9fwZpUlaWAdDQ6XRomsbQ0DDx+AizRXazCUmyAiABXm8XAD5fCIvNguvWQtpaTwPw0i8+AmDnrlW0fArG8CnSfjpTacCCBdejTbBCJ4CAwEeHWtPSgJdfq9d8vhCuGgeNTW5qneW0eDqx2CwE1AiNmz5O7q+N8qPNRPPS0oC5FhOZGRn856tvosVH0GVkgnDhvmvXrpw1TXC3ellV70oJwecLsXZZLY2bPr74Yc5I4Lp0DpWXm8lrrzch6PXkmS3kzplDbm4uubm5AGzZ8lbajBuNRgCUoEJAPcmqehctnk4kyYq71Zv2/mlpQOeX5zFlZaLTZ6DF46DTIQgCaBq5OTlos/T0laCC1WbB5wvhI8RsUtpOsPgqc+q92Wxh7twiBgb66Oo6M2uHrHWWpxyfJFnx/TEJYCypqoKqKrP6hLzerpRRJ6NBUhiuGgcvsT+t/YWpvPzlppq/KkeyW3A5q2lschOMaDTUzcdungeAp9XLtZKVVk8nVpuFayUrX/hCqe+SDlGSrPh8IYheYMcXUDCbjNht2bhqHATUk3hbE5rpqCnBbp73zZygfpaF4HJW8/LWvanPLZ5OGpvcAISCCl/4QtQ4y1PvgZRAWjyduGoctHg6EQDBKKCoKoJRQLJbsNuyUYJKSmvkgILJbMLnC+Fu9U6tAbFohD/s+jGFOTF6Bgxj/g5S6NxOdnZ2Wsy//ru/AUgxHIxoPLJmaQIECQN9FTnn7+sZMLxTmBMzjd4/q2fAYC7MiQ33DBhyXm452QHgrHHgafXSpUYoHkWOoaBC1GjEApjMJiJqBJPZRJcawQIo0zGBzuPdCDo9mnYB7QEQjxNRzrLg5gVpCaD+nvmsqnfx61/9hoLCTELnYmRmZRKNDvHa39ctKrht+6fn9t2TVXDb9sHkNef23aPvGTBUFebEgg/+8t2vYjGAEQwGPXmF8y7A6HpXSihrl9WmTAogokamK4CvsBfn0t0dGfe9rchEIBikpqaW7u5gWhoQUE/y9ut7ycuDnrPD7NsXnhGYWVlv0QxZAsPDGjk5Aivvui/FbIevC5vFlBJI854WbLZs7KIFd+uZqaOAPjNChk6HTtdPfttGUKKoS/8BDdDpdPT1nU9LA5KqbzTqMBr0dHeXwNcEusH3nrQyoOvNanh6XLLxVpMiANx7b4E2FjlKkpVQUMFkNKJENV7evJs1a24CQPYFIKpNrQHyiZ4EvNU0NC2OIIz6TUFA0zTKy+deMItvQMvuWYCqqOxtOiY0NNRpXV0TA52DBw/OCOYmc4hAMIxUmnMhVEe11HdRYe7McECS+Xg8jhYfQdO0tJhPAShLAkzt3NksXI5Qq0a1VJgMBBPpu88/AAxcKtHl9Qu1E3IibKxadzOv/PMH5Oca0TQN5XyEs+cnt8/sbJMWDkfYsHElmcMDDGUkpP+Ln+xiZCTOw+t/QEBRcFRLCaDT5sNRLSHL/kT+sOnDSfd/9Inva7IcQhStRC0mXnnyvbTqD5dogN1uQXKUJOxz8yGCSj+BUN+oBgjT0JKxn0ZQR2PwyEg84TxFGzbRhrfNh91iwW6x4GluQZLKiBCdcv+oqmEQThNVLRxwt6etHZcAoUBAQR1Vk1Xrbp7xhgMDEXJysvG1djKUkUdATth0RoY+9cRl2Y8aVIgQJUIUSSrD5zuRquJMmhgZY4kYr36OVDYw+7mA3W4hEFAIBJQxT1WYQYUoC03TkGoSCUzyryDoODb8j7z6y1PIsh9nXSIuy7J/nFZMWSEyGqH0enwBBcluAf4nvVzg0Se+rwGIpaXIfj+7m45RtaiAjiPnJrxgqXM+0iIRhfPs3HaISDA+PmrIgaStElU1pEUist/PSy8kDiqK9gnXJ6+R5RC7m9rJyspicHAQnQtcunzuXLWKXY2NrP+7B0evC6EwPgR7PccBqGuoSOUSDStenLom6HJW4/a0AVBWmYMoWjHas5Eqi/E0fY7kKMPnPYGjsgBMQupmz/zsLn762O+w222j5hMch+9lOURzqxfz4OmLtOzS9alrShMCGBxMAD+XLp/holJ2NTYyXFTK889tB+C2Vbdy4HAvOX1nU9c7nPOxWxLn2/LbV3GtvG1qDXh+432a7Pcjlpbyyua9LHWVp5yNHAgQjWrUrR4FD0dD1DkX0Cb7sZCH7PdzLlDCyMgQ+fl59PdH2LZt2+SobeVKCgsLCIf7GR7WeOONNyZ3Ui548a517Pz9J2R0+4kMmbAVJvxAsMdAqFdPdW0JaiCMwzkf3/79uFbeht08jy1NB2jcfGhyDWhu9aaSj6WuclzOajY8u4OG1TdjNAtEMdC87TCOygJ8R88hlSZUWPb7cTmraVjxIgZDBrHY8LRsbs+e3cRiQ+h0Anr91Hllg6UwgRTP+RkGbIUxKpcs4cDhXm5bkn8h5lWCfLSL2iUrCCjniSoh6D0+tQbsfOdxTZYvoC/fEZm6+htxe9oQS0vZ2XSANeu/h7f1DD7vCZz11yWk3xtB7ugiu/8qioqKOXu2m6wsIzt27Jj0hj/60V+TkZFFOBzGaDSyffv2Sdev+PENDJw5QV5eBiZbFbWLKtn0q3epKg/T0XlpJuo7cgZpUcnYz5NqgH6uPeupxp2f0OaVsVh0DEfho4P9VIiLOB38A66GRWzd9CG3OMupuK6Y66+6ipf//X0qCudw952L6fh8AKMxkb3pdBodHb5JQFIWDsdNGI16BEGPXq/ns88+m1QAf3H7tdy9ejn7/1ehq22QE0NR5uV+ibRkCaqqZ0TJIpPs1Gv5qnnMyerm7nWLOR1UkI+Gnp7UxLr8uRQtKGTtqtV0+XP5xNuDqqq0eTvo8ueyd9tXFFmu5ZN3+/jk3T46jmRQab+BNk8fz/3TfjIzMxgZgYICK3p91jhmL+0iDQIj9PX1YzDoMJlMU6poIBrF7WmjIHoKcf4pFhaOsPaB+1H9IR5dd+sl6+uW1aLGC3F7TvPIuuVTA6F7H7yGhUX5VC0aJmQ6w2LnXBRFQVVVYtopiot66Fa+YOnqP+PGO+YQVD4mpp3CUjpEtXMOOl0G0WgEnU4/rk2WYHaCG+oy0TQ9PT29fPXVV1MecO2yWtq7e6ldsoJzxqsJnPw8FQnaRuHzWNrw7A4eWbcci1Fgw7M7po8EN273sLAoH1kO8eTPf8jylfNR1QhRUz620QpL87bDuJzVuJzV2KsTdpaTk8Pg4CCqGiIvL29ahVNBAL1eT37+1Os3bvew4js3IIpWFhblo8SvJXOehMtZTYsnSF9//7iXVBxmS9MB5ICCVByeVmtMS4KQRN2sC0kqTsXl5194h7rVN2G2mPC2nuGVF94ft8HFwOZicDPV2tP+C1hgaJqZZWZmJkNDQ9MGe9MSwNfm1TsewL31MEE1gs1sorGpfUqmUgwN6ccceuKGaVIAQ9rsFKezc7IJD4RnTwCibXy+JF8EfRePNi1SaMxRgi+gYIxq7N6VENbOtx5PocJocLxaSmJxKuyaS60Ej5xDjqjU1JRTLZbSsOLFS86Un29GkhZw8OCBtDXgCl2hK3SFrtAVukJX6P8t/dGjpPt/f8wKDAO6cMczeiCeXbVBE3S6uBaPa2N4GBlFtcNAfPQlvPrdikmHFoUlS1wTQuH9+92TCid53VTr0qUlS1xaLNH/xmAwABCLxTh48MCE97311sWawWCY9rkyvikDl5vxySgpiJn+NiEdq6g0XlK4FMuEPWKZAKQaoF/3uuIDLjPN1ERnapo6rtCVMDirtGHjSq1x8yEAykQLu5vaZ3TPh//lh5pRiZCcAUj2FC/XmTNmWwCNmw+xvGEhQKrNnnSW0+kyH2hsZ3F1WWoG4HLTrPuA5EyBGgyPa7FPl6SyAULq58CFWYDLSbOuAckWNSRmDWY6X1A8rvf/J+ADRNE+YZhKzhgsr69IzR4AuFs7aVh9Mxby8B2RE/NCzvnjrrWQhygmBqM3/dtvUrMB7ngvb/7kcQAC6kmadx5jd1N7WjykPfZ77+qqpwaGh7nFeS2xaD93PlhNpkXHVXPnMEKMuXPnoKpqovfvD/DQfbfT3HQYUbTTH+1FdJTg9Rwn6A8R9IfwH+2iouIqnnvhvygT7RxVYxw71MpwUSnl4Sh/Xmll1/a3EStLqZAKaG46+vS36gOipnzqVt+EWJl4Yq172rFEDaPj7cXsdXcilpamus1uTxsuZzUK53E5q1P7mO3ZnJAVHln/l4iilWK7Cd8RmYxuP8NFpTR890bc8V7cntOsfeD+hDa9tS9tE0hbA0xG4anc4Rgf7utEcpRhn5tNYWUBzXvaeei+2xGEGNWOMkTRztY9Ldx952K8R3wYzSaiahzfURnp5nlYCudQ5SghqsZpPujloTVL+fij94nFNLJiKhWVVWQHvoTYOebkX83ZaIxrSq/nv/d8+vS36gMWO8s1yVGGo6aErZs+pKF+cWp4ornpE6RF4hh/YeXlrXsRq4qx5ZtSYfMS/zHa+1//t3fQcuQokWAH588Pk1NSxvHPexg7C5AuD2kL4F//424NEo3TNeu/h6/1BDbLLbR5O7Ca+zCaBfa6O4ELEyhuTxvu1k6e+dldPLPBM24/c5mJWqcN1R+ivbuX8+2QtxAeu8eJ29OGTw7Q0LAQ91v7sBRVMLRmy3zgy1FzNia1WtDphgbafx7LrtqgjdYJNGDkt4vnaw8cOC5MKYCvS0IuTkYaGuq0ibvAKoqiIIoi1Y4qPjj6PtZICcHRxqlNtFPtqGLnm+ObrRuecab8hNvTRuBkAhPY511HIBpl7bJatjQdQFVUHlm3fMIpsGRNIFk7mKyWkJFuvn/jHXMwW0xs3fQhjsoC5GCYSG8eiqKw2DmX9u4zVC26hqCSj8t5DW5PP7IcIqadIqj0X7Jfsuf//HPbsRXGOGe8mhXfuYF3PvqUx+5xsuHZHdQ6Sli7bvnX9v9nUi/IOFZRmV1x7Gj4onqACRhZJp8YvKh2IIxxniNAxgOjqm8zm4ia8lHVczTUVyOKVn69+QMWitbU7EEKIFWXIOUXIYpW3nv7nXEHavEEeXTdrbT36FH6IiwsykIUrazgBjZu9yAVh5EDCluaDiAVh+lIs1iTtg94+IkfaI6aElQlQvO2w/z0iRWpmcOxswYTJDXM0gyA8E3Nd1agsCIH2Oo9gc1sYs36713Szt675zgz/29RE7FY9JvMAnwLUNim0yabH5gpFReXcPXVpRw//gU9PT2XnYf/AzqPFLAzD801AAAAAElFTkSuQmCC"},{id:"scarecrow",name:"稻草人",slim:!1,hidden:!0,png:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAh1BMVEUAAAAjHRMnJycpIhczKhk6Lxw6MB47Lxs+Mh1ENyBGPSxHLi1LQjFSSDVTNi1ZUDtbPC5jQS5sSC5xSy58Uy+BVy+CdFWEWS+HNRyIXC+KcyCLcRCSQSOUfRCUgB6ei2CkUSulSSyrkiWsjQiwmGS9pRC/pW6/qzHJrXDLtjDNsgjTuH3mzJRisXMtAAAAAXRSTlMAQObYZgAAAyFJREFUWMPtV3F/ojAM1VFFbt6OynAnCHW0FrB8/893L4Xq5Nah7t+llLT8zGsS2vCczQY5FlIWuSycnt0r+VGSrXT6bgDYnORRSqfv9wDe5yf0Qd8NUOQFxZ87/UAOsLbMT04/koPjyb6DXt8PcMTLk0Xh9M2GVV3W1DPqbTnMqta1SYCMDCoyRCOAiiCyqrIgZT3tQZVVWUm9Ii/6cQUpyatqGmB/OBz2f/f794Md7TEmfXjf93o6BKxXDi07a/hRWm/KGwCsSTukss0cBGKgcCYB8PPWJqymlPXjIakEM/0WKmc+ZH2YtxnN0G7aCxHrm5t3v6x04SDuuTZa0179D2Cwj6YADITqxScAUUR9EkBoQ/XikxAYoz4ZwsuzpnpxZRywkIVRhBtdYbjdbpXQ6z+/16ZRmAhlFELHMy10wrXWxtB1cR9GqyhakWYWQCjd6PW66YzaCpoZC6EVIGKtMMYjdQagVVdA6AEY2woE2jVCmM5oAQAsqYGiBIehUnaI/tEDFoUEwMKAsaAH6JTouqYHwIo7DvvXHYUhlBAJbpcc9ACrAKsHEACopuu0gAMDgBI7LmKepfHbJo1TnsY7np4B5lgYCVjR6iELKASlOyTQ6EYJmwOlFNc8zdNCpoDgJa8+AgRsjsUBEAThIrQAyhjRINM9ACCE0fGbPO7ofPCkzmR52Y2hBXgOg3kAZ5ADOK1M89zACRvCCwWhlasXTl+SCMMw4SyYPz1hOCcAYXjSaOw7gVnC8RqVuK4X5eWY8xQrv8Zs/hRvYqTHbqQmboFiNG2kOqF9pFy9cPoMkKQJclruNunmLUmKFjuaLRYRrsYIGi+XCGW5uKoX9Ydjbk//rtBFVciiLmq7LxYRW0TLhjYZzthS4XauF75qTV/U2XeEvmrfApCPfJGvQniEE/zIj/zI7Mt6cDMv8NWDm3mBrx7czAt89eAmXuCTMV/w8gKfjPmClxf4ZMwXvLzgCw+u+IKXF3hzMOILXl7gkzFf8PICL8CIL3h5gTeJI77g5QXeJI74gpcX+GTMF7y8wCdjvuDlBf6/gdd8YYoX/AMhnqLFr/RkuQAAAABJRU5ErkJggg=="}];
const Skins = (() => {
  const canv = new Map(); // id -> 64 x 64 canvas
  const loading = new Map();
  let presetsP = null;
  function presets() {
    if (self.SKIN_PRESETS) return Promise.resolve(self.SKIN_PRESETS);
    if (!presetsP) presetsP = new Promise(res => {
      const s = document.createElement('script');
      s.src = 'js/skins_data.js';
      s.onload = () => res(self.SKIN_PRESETS || []);
      s.onerror = () => res([]);
      document.head.appendChild(s);
    });
    return presetsP;
  }

  // ---- 自己上传的皮肤（这一版新增）----
  // 图片在这里被压成 64×64 的 PNG 存到本机；联机时会把这张图一起发给别人，
  // 所以 id 用图片内容的短哈希，同名同图的人不会互相覆盖。
  const UP_PREFIX = 'u:';
  const UP_KEY = id => 'mcjs-skin-up:' + id.slice(2);
  const UP_LIST = 'mcjs-skin-ups';
  const hashOf = s => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 4) {
      h ^= s.charCodeAt(i) | (s.charCodeAt(i + 1) || 0) << 8 | (s.charCodeAt(i + 2) || 0) << 16;
      h = h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24)) >>> 0;
    }
    return (h >>> 0).toString(36).padStart(7, '0').slice(-7);
  };
  function uploads() {
    try {
      const l = JSON.parse(localStorage.getItem(UP_LIST) || '[]');
      return Array.isArray(l) ? l.filter(x => x && x.id) : [];
    } catch (e) {
      return [];
    }
  }
  function saveUploads(l) {
    try {
      localStorage.setItem(UP_LIST, JSON.stringify(l.slice(0, 12)));
    } catch (e) {}
  }
  // a data URL of a 64×64 PNG for a skin
  function store(id, png) {
    try {
      localStorage.setItem(UP_KEY(id), png);
    } catch (e) {
      // 本机存不下（隐私模式 / 空间满）：这一个会话里还能用，刷新就没了
    }
  }
  function pngOf(id) {
    try {
      return localStorage.getItem(UP_KEY(id)) || null;
    } catch (e) {
      return null;
    }
  }
  // 别人房间里发过来的皮肤图：记下来，下次进同一个房间就不用再收一次
  function remember(id, png) {
    if (!id || !id.startsWith(UP_PREFIX) || typeof png !== 'string' || !png.startsWith('data:image/')) return;
    if (png.length > 96 * 1024) return;
    if (canv.has(id)) return;
    const l = uploads();
    if (!l.some(x => x.id === id)) {
      l.unshift({
        id,
        name: '其他人的皮肤',
        at: Date.now(),
        remote: true
      });
      saveUploads(l);
    }
    if (!pngOf(id)) store(id, png);
  }
  // 把一张上传的图片变成 64×64 皮肤：不认识的尺寸、读不出来的图，都给一句人话
  async function fromFile(file) {
    if (!file) throw new Error('没有选图片');
    const blob = URL.createObjectURL(file);
    let img;
    try {
      img = await loadImg(blob);
    } catch (e) {
      URL.revokeObjectURL(blob);
      throw new Error('这张图片读不出来，换一张 PNG / JPG / WebP 试试');
    }
    URL.revokeObjectURL(blob);
    const w = img.naturalWidth || img.width,
      h = img.naturalHeight || img.height;
    // 原版皮肤：64×64 / 64×32（高清皮肤是它们的整数倍，比如 128×128）
    const okSize = (w === 64 && (h === 64 || h === 32)) || (w === 128 && (h === 128 || h === 64)) || (w === 256 && (h === 256 || h === 128));
    if (!okSize) throw new Error('皮肤尺寸不对：要 64×64（或旧版 64×32），高清皮肤可以是 128×128 / 256×256');
    // 高清皮肤缩回 64×64（最近邻，保留像素风的硬边）
    let src = img;
    if (w !== 64) {
      const t = document.createElement('canvas');
      t.width = 64;
      t.height = h / (w / 64);
      const x = t.getContext('2d');
      x.imageSmoothingEnabled = false;
      x.drawImage(img, 0, 0, t.width, t.height);
      src = t;
    }
    const cv = normalize(src);
    const png = cv.toDataURL('image/png');
    const id = UP_PREFIX + hashOf(png);
    store(id, png);
    const l = uploads().filter(x => x.id !== id);
    l.unshift({
      id,
      name: (file.name || '我的皮肤').replace(/\.[^.]+$/, '').slice(0, 24),
      at: Date.now()
    });
    saveUploads(l);
    canv.set(id, cv);
    return {
      id,
      png,
      // 64×32 的老皮肤都是粗手臂；64×64 的让玩家自己在「手臂」里选
      slim: false
    };
  }
  function removeUpload(id) {
    try {
      localStorage.removeItem(UP_KEY(id));
    } catch (e) {}
    saveUploads(uploads().filter(x => x.id !== id));
    canv.delete(id);
  }
  const isUpload = id => typeof id === 'string' && id.startsWith(UP_PREFIX);
  // an image -> a 64 x 64 skin canvas (vanilla SkinTextureDownloader.processLegacySkin for 64 x 32 ones)
  function normalize(img) {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 64;
    const x = cv.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(img, 0, 0);
    if (img.height === 32) {
      const copy = (sx, sy, dx, dy, w, h) => {
        const d = x.getImageData(sx, sy, w, h),
          o = x.createImageData(w, h);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let k = 0; k < 4; k++) o.data[(j * w + i) * 4 + k] = d.data[(j * w + (w - 1 - i)) * 4 + k];
        x.putImageData(o, sx + dx, sy + dy);
      };
      copy(4, 16, 16, 32, 4, 4);
      copy(8, 16, 16, 32, 4, 4);
      copy(0, 20, 24, 32, 4, 12);
      copy(4, 20, 16, 32, 4, 12);
      copy(8, 20, 8, 32, 4, 12);
      copy(12, 20, 16, 32, 4, 12);
      copy(44, 16, -8, 32, 4, 4);
      copy(48, 16, -8, 32, 4, 4);
      copy(40, 20, 0, 32, 4, 12);
      copy(44, 20, -8, 32, 4, 12);
      copy(48, 20, -16, 32, 4, 12);
      copy(52, 20, -8, 32, 4, 12);
    }
    // the base layer has no see-through pixels; a hat drawn fully opaque (old skins) is no hat at all
    const d = x.getImageData(0, 0, 64, 64),
      p = d.data,
      A = (i, j) => p[(j * 64 + i) * 4 + 3];
    const opaque = (x0, y0, x1, y1) => {
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) p[(j * 64 + i) * 4 + 3] = 255;
    };
    opaque(0, 0, 32, 16);
    opaque(0, 16, 64, 32);
    opaque(16, 48, 48, 64);
    let full = true;
    for (let j = 0; j < 16 && full; j++) for (let i = 32; i < 64; i++) if (A(i, j) < 128) {
      full = false;
      break;
    }
    if (full) for (let j = 0; j < 16; j++) for (let i = 32; i < 64; i++) p[(j * 64 + i) * 4 + 3] = 0;
    x.putImageData(d, 0, 0);
    return cv;
  }
  const loadImg = src => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('皮肤图片读不出来'));
    im.src = src;
  });
  // a skin's canvas: 'p:<preset id>' or 'm:<premium name>' (loaded once, then from memory)
  function load(id) {
    if (canv.has(id)) return Promise.resolve(canv.get(id));
    if (loading.has(id)) return loading.get(id);
    const p = (async () => {
      let src,
        slim = false;
      if (id.startsWith('p:')) {
        const s = (await presets()).find(q => q.id === id.slice(2));
        if (!s) throw new Error('没有这个皮肤');
        src = s.png;
        slim = s.slim;
      } else if (id.startsWith('m:')) {
        let v = null;
        try {
          v = JSON.parse(localStorage.getItem('mcjs-skin-' + id.slice(2).toLowerCase()) || 'null');
        } catch (e) {}
        if (!v || Date.now() - v.at > 86400e3) {
          // 正版皮肤查询：自建服务器的网络到不了 Mojang，这一步走 catmeowgo.top 的 Cloudflare Function 代查
          const sr = await fetch('https://api.catmeowgo.top/tinymc/api/skin?name=' + encodeURIComponent(id.slice(2)));
          const sj = await sr.json().catch(() => ({ error: '查询失败（HTTP ' + sr.status + '）' }));
          if (!sr.ok || sj.error) throw new Error(sj.error || ('HTTP ' + sr.status));
          v = sj;
          v.at = Date.now();
          try {
            localStorage.setItem('mcjs-skin-' + id.slice(2).toLowerCase(), JSON.stringify(v));
          } catch (e) {}
        }
        src = 'data:image/png;base64,' + v.png;
        slim = v.slim;
      } else if (id.startsWith('u:')) {
        // 自己上传的皮肤：本机存的图（别人发过来的也在这里）
        const png = pngOf(id);
        if (!png) throw new Error('这张皮肤图不在这台设备上（可以重新上传一次）');
        src = png;
        slim = false;
      } else throw new Error('皮肤编号不对');
      const cv = normalize(await loadImg(src));
      cv.slim = slim;
      canv.set(id, cv);
      return cv;
    })();
    loading.set(id, p);
    p.catch(() => loading.delete(id));
    return p;
  }
  // a look ({skin: id, slim, cape}) -> what to draw; skins still loading show Steve meanwhile
  const keyOf = id => 'skin_' + id.replace(/[^A-Za-z0-9_:]/g, '_');
  function tex(r, id) {
    if (!id) return 'steve';
    const k = keyOf(id);
    if (r.entityTex[k]) return k;
    const cv = canv.get(id);
    if (cv) {
      r.entityTex[k] = r.tex2D(cv, false);
      return k;
    }
    load(id).catch(() => {});
    return 'steve';
  }
  // this player's look: the preview being chosen, else the account's (a premium skin only once 三连 is done)
  let preview = null;
  function lookOf(g, e) {
    if (e === g.player) {
      if (preview) return preview;
      const s = Account.data && Account.data.skin;
      if (!s) return null;
      return s;
    }
    return e.look || null;
  }
  function initModels(r) {
    if (r.models.steve_slim) return;
    const P = parts => {
      for (const p of parts) p.mesh = r.makeModelPart(p.boxes, 64, 64);
      return {
        parts
      };
    };
    // slim arms (vanilla PlayerModel slim: 3 px wide, the pivot in the same place)
    r.models.steve_slim = P(r.models.steve.parts.map(p => {
      if (p.name === 'rarm') return {
        name: 'rarm',
        pivot: [5.5, 22, 0],
        boxes: [[40, 16, -1.5, -10, -2, 3, 12, 4], [40, 32, -1.5, -10, -2, 3, 12, 4, 0.25]]
      };
      if (p.name === 'larm') return {
        name: 'larm',
        pivot: [-5.5, 22, 0],
        boxes: [[32, 48, -1.5, -10, -2, 3, 12, 4], [48, 48, -1.5, -10, -2, 3, 12, 4, 0.25]]
      };
      return {
        name: p.name,
        pivot: p.pivot,
        boxes: p.boxes,
        rotX: p.rotX,
        rotY: p.rotY,
        parent: p.parent
      };
    }));
    r.models.arm_slim = P([{
      name: 'arm',
      pivot: [0, 0, 0],
      boxes: [[40, 16, -1.5, -10, -2, 3, 12, 4], [40, 32, -1.5, -10, -2, 3, 12, 4, 0.25]]
    }]);
    r.models.arm_left_slim = P([{
      name: 'arm',
      pivot: [0, 0, 0],
      boxes: [[32, 48, -1.5, -10, -2, 3, 12, 4], [48, 48, -1.5, -10, -2, 3, 12, 4, 0.25]]
    }]);
  }
  const api = {
    presets,
    load,
    normalize,
    // 上传皮肤（这一版新增）：选文件 → 64×64 → 存本机 → 返回 {id, png, slim}
    uploads,
    fromFile,
    removeUpload,
    remember,
    isUpload,
    pngOf,
    modelOf(g, e) {
      const l = lookOf(g, e);
      if (l && l.slim) {
        initModels(g.renderer);
        return 'steve_slim';
      }
      return 'steve';
    },
    texOf(g, e) {
      const l = lookOf(g, e);
      return tex(g.renderer, l && l.skin);
    },
    armOf(g, left) {
      const l = lookOf(g, g.player);
      if (l && l.slim) {
        initModels(g.renderer);
        return left ? 'arm_left_slim' : 'arm_slim';
      }
      return left ? 'arm_left' : 'arm';
    },
    setPreview(l) {
      preview = l;
    },
    preview() {
      return preview;
    },
    // what this player wears, for the others in a room (and the decorations it owns: cosmetics.js)
    mine(g) {
      const l = lookOf(g, g.player) || {};
      const out = {
        skin: l.skin || null,
        slim: !!l.slim,
        cape: Capes.of(g, g.player),
        ...(typeof Cosmetics !== 'undefined' ? Cosmetics.mine(g) : {})
      };
      // 自己上传的皮肤：连图一起发过去，别人的设备上才画得出来
      if (isUpload(out.skin)) {
        const png = pngOf(out.skin);
        if (png && png.length <= 96 * 1024) out.png = png;
      }
      return out;
    }
  };
  return api;
})();

// ---- in a room: tell the others what this player wears, and take theirs ----
(() => {
  // (hat, pet, pre: the decorations' names, cosmetics.js - the room service checked they are owned)
  // (u:... = 自己上传的皮肤，图跟着 look 一起过来)
  const word = v => !v || /^[a-z]{3,16}$/.test(String(v));
  const okSkin = id => !id || /^(p:[a-z_]{3,20}|m:[A-Za-z0-9_]{3,16}|u:[a-z0-9]{4,16})$/.test(String(id));
  const ok = l => l && typeof l === 'object' && okSkin(l.skin) && (!l.cape || Capes.info(l.cape)) && word(l.hat) && word(l.pet) && word(l.pre);
  const om = NetClient.prototype.onMessage;
  NetClient.prototype.onMessage = function (m) {
    if (m && m.t === 'look') {
      if (!ok(m.look)) return;
      if (Skins.isUpload(m.look.skin) && m.look.png) Skins.remember(m.look.skin, m.look.png);
      (this.looks || (this.looks = new Map())).set(String(m.name), {
        skin: m.look.skin || null,
        slim: !!m.look.slim,
        cape: m.look.cape || null,
        hat: m.look.hat || null,
        pet: m.look.pet || null,
        pre: m.look.pre || null
      });
      for (const e of this.g.entities) if (e.type === 'player' && e.name === m.name) e.look = this.looks.get(m.name);
      return;
    }
    const r = om.call(this, m);
    if (m && m.t === 'room') this.sendLook();
    if (m && m.t === 'spawn' && m.type === 'player') this.sendLook();
    return r;
  };
  NetClient.prototype.sendLook = function () {
    try {
      if (!this.g || !this.g.player) return;
      let look = Skins.mine(this.g);
      this._lookN = (this._lookN || 0) + 1;
      // 自己上传的皮肤 PNG 只在第一次（以及每 8 次补发一次给后来进房间的人）带上，避免每几秒几万字节
      if (look && look.png) {
        if (this._lookSentOnce && this._lookN % 8 !== 0) { look = Object.assign({}, look); delete look.png; }
        this._lookSentOnce = true;
      }
      this.send({
        t: 'look',
        look
      });
    } catch (e) {}
  };
  // 联机服务器不会替后来的人保存别人的外观：每隔几秒补发一次（很小，不含上传皮肤大图时约几十字节）
  setInterval(() => {
    try {
      const g = window.game;
      if (g && g.net && g.state === 'play' && g.net.sendLook) g.net.sendLook();
    } catch (e) {}
  }, 5000);
  // a player who appears gets the look already known for its name
  const dm = Game.prototype.drawMob;
  Game.prototype.drawMob = function (e, ip, a, env, l) {
    if (e.type === 'player' && e !== this.player && !e.look && this.net && this.net.looks) e.look = this.net.looks.get(e.name) || null;
    return dm.call(this, e, ip, a, env, l);
  };
})();

// ---- 皮肤和装饰: a turning 3D preview, the skins, the capes, the hats, pets and name prefixes (cosmetics.js);
// locked ones say how to get them ----
class WardrobeScreen extends FormScreen {
  constructor(game, parent) {
    super(game, '皮肤和装饰', parent);
    this.titleY = 8;
    const s = Account.data && Account.data.skin || {};
    this.look = {
      skin: s.skin || null,
      slim: !!s.slim,
      cape: s.cape || null,
      hat: s.hat || null,
      pet: s.pet || null,
      pre: s.pre || null
    };
    this.tab = 'skin';
    this.page = 0;
    this.mojang = s.skin && s.skin.startsWith('m:') ? s.skin.slice(2) : '';
    // 玩家名由 B站 授权决定，这个界面不再提供改名
    this.list = [];
    this.yaw = 0.5;
    this.drag = null;
    this.busy = false;
    this._fishSynced = false;
    try {
      window.addEventListener('tmc-bigfish-unlocked', () => {
        if (this.game.ui.screen !== this) return;
        this.say('已领取大肥鱼宠物，AI 大肥鱼也自动解锁啦！');
        this.layout();
      });
    } catch (e) {}
    Skins.presets().then(l => {
      this.list = l;
      for (const p of l) Skins.load('p:' + p.id).catch(() => {});
      if (this.game.ui.screen === this) this.layout();
    });
    Account.loadGate();
  }
  get dirty() {
    const s = Account.data && Account.data.skin || {};
    return (s.skin || null) !== this.look.skin || !!s.slim !== this.look.slim || ['cape', 'hat', 'pet', 'pre'].some(k => (s[k] || null) !== (this.look[k] || null));
  }
  // a sign-in reward not owned yet: to the sign-in card (checkin.js), else a line saying how
  toCheckin(id) {
    if (this.giftOf(id) && typeof NewsBoard !== 'undefined') {
      NewsBoard.open(this.game, this, false);
      return;
    }
    const inf = typeof Cosmetics !== 'undefined' && Cosmetics.info(id);
    if (inf && inf.go === 'mods' && typeof openModsScreen === 'function') {
      openModsScreen(this.game, this);
      return;
    }
    if (inf && inf.go === 'charge' && typeof Cosmetics !== 'undefined' && Cosmetics.openBigFishCharge) {
      this.say('正在打开 B站充电面板…');
      // 直接同步调用：Toy SDK 的 openChargePanel 需要用户点击的 user activation
      Promise.resolve(Cosmetics.openBigFishCharge()).then(r => {
        if (r && r.owned) this.say('已领取大肥鱼宠物，AI 大肥鱼也自动解锁啦！');
        else if (r && r.error) this.say(r.error, true);
        else if (r && r.opened) this.say('在 B站充电面板完成 12 元档充电后回到这里，会自动领取大肥鱼宠物');
        else this.say('打开 B站充电面板失败，请稍后再试', true);
        if (this.game.ui.screen === this) this.layout();
      });
      return;
    }
    if (inf && inf.how) {
      this.say(inf.how[0]);
      return;
    }
    if (typeof CheckinScreen !== 'undefined' && typeof Checkin !== 'undefined' && Checkin.shown()) this.game.ui.open(new CheckinScreen(this.game, this));else this.say('签到活动奖励：活动期间每天登录签到，累计签到就能领');
  }
  // how a locked sign-in reward is got: its day in the event's rewards as last read (checkin.js keeps it, also
  // across reloads; the server may change the order, so never hardcoded), else just that it's a reward
  // an announcement's gift (news.js): the published announcement that gives it
  giftOf(id) {
    return !!id && typeof NewsBoard !== 'undefined' && (NewsBoard.list || []).some(x => x.gift === id && !x.draft);
  }
  evHow(id) {
    if (this.giftOf(id)) return ['公告里的礼物', '点一下去领取'];
    // (one given some other way - cosmetics.js LIST: how)
    const inf = typeof Cosmetics !== 'undefined' && Cosmetics.info(id);
    if (inf && inf.how) return inf.how;
    const st = typeof Checkin !== 'undefined' && Checkin.st,
      R = st && st.event && Array.isArray(st.event.rewards) ? st.event.rewards : [];
    const i = R.indexOf(id);
    return [i >= 0 ? '签到第 ' + (i + 1) + ' 天' : '签到活动奖励', ...(typeof Checkin !== 'undefined' && Checkin.shown() ? ['点一下去签到'] : [])];
  }
  pv() {
    const u = this.game.ui;
    return {
      x: Math.max(8, Math.floor(u.w / 2 - 190)),
      y: 26,
      w: 110,
      h: 170
    };
  }
  layout() {
    const u = this.game.ui,
      g = this.game,
      P = this.pv(),
      x0 = P.x + P.w + 10,
      W = Math.min(270, u.w - x0 - 8);
    this.fields = {};
    this.widgets = [];
    const TABS = [['skin', '皮肤'], ['cape', '披风'], ['hat', '帽子'], ['pet', '宠物'], ['pre', '前缀']],
      tw = W / TABS.length;
    TABS.forEach(([k, cn], i) => this.widgets.push({
      x: Math.round(x0 + i * tw),
      y: 24,
      w: Math.round(x0 + (i + 1) * tw) - Math.round(x0 + i * tw) - 2,
      h: 18,
      label: cn,
      color: this.tab === k ? '#FFFF55' : undefined,
      onClick: () => {
        this.tab = k;
        this.page = 0;
        this.layout();
      }
    }));
    const cell = 30,
      cols = Math.max(3, Math.floor(W / cell)),
      y0 = 48;
    if (this.tab === 'skin') {
      // 默认皮肤 + 预设 + 自己上传的（u:...）
      const ups = Skins.uploads().map(u => ({
        id: u.id,
        up: true,
        name: u.name || '我的皮肤',
        slim: false
      }));
      const items = [{
        id: null,
        name: '默认（史蒂夫）'
      }, ...this.list.filter(p => p.own), ...ups];
      items.forEach((p, i) => {
        const cx = x0 + i % cols * cell,
          cy = y0 + Math.floor(i / cols) * (cell + 2);
        const sid = p.id ? (p.up ? p.id : 'p:' + p.id) : null;
        this.widgets.push({
          x: cx,
          y: cy,
          w: cell - 2,
          h: cell - 2,
          label: '',
          skinIcon: p.up ? p.id : p.id,
          skinRaw: !!p.up,
          sel: sid === this.look.skin,
          tip: [p.name + (p.id ? p.slim ? '（纤细）' : '（经典）' : '')],
          onClick: () => {
            this.look.skin = sid;
            this.look.slim = !!p.slim;
            this.layout();
          }
        });
      });
      const yy = y0 + Math.ceil(items.length / cols) * (cell + 2) + 6;
      this.widgets.push({
        x: x0,
        y: yy,
        w: W,
        h: 18,
        label: () => '手臂：' + (this.look.slim ? '纤细（3 像素，Alex）' : '经典（4 像素，Steve）'),
        onClick: () => {
          this.look.slim = !this.look.slim;
        }
      }, {
        x: x0,
        y: yy + 22,
        w: W,
        h: 18,
        gold: true,
        label: () => this.busy ? '正在读取图片…' : '上传自己的皮肤（PNG / JPG / WebP）',
        enabled: !this.busy,
        tip: ['原版尺寸：64×64（旧版 64×32），高清 128×128 / 256×256 也行', '图片只存在这台设备上，同时可以给同房间的人看到'],
        onClick: () => this.pickFile()
      });
      // 正版玩家皮肤：按名字查（走原来内置的房间服务），一直可用
      this.addField('mojang', x0, yy + 52, W - 54, '正版玩家的皮肤（输入玩家名）', 16, nameOnly);
      const skinOK = typeof Account !== 'undefined' && Account.has('skin');
      this.widgets.push({
        x: x0 + W - 50,
        y: yy + 52,
        w: 50,
        h: 20,
        label: () => this.busy ? '…' : (skinOK ? '使用' : '未解锁'),
        enabled: !this.busy,
        tip: skinOK ? ['读取正版玩家的皮肤'] : ['给视频三连（点赞 + 投币 + 收藏）后解锁'],
        onClick: () => {
          if (!skinOK) { g.ui.open(new UnlockScreen(g, this, '正版玩家皮肤需要给视频三连（点赞 + 投币 + 收藏）')); return; }
          this.useMojang();
        }
      });
      // （玩家名由识别码登录决定，这里不放改名输入框了）
    } else if (this.tab === 'cape') {
      const items = [{
        id: null,
        name: '不穿披风'
      }, ...Capes.list.filter(c => !c.admin || Capes.unlocked(c.id))];
      items.forEach((c, i) => {
        const cx = x0 + i % cols * cell,
          cy = y0 + Math.floor(i / cols) * (cell + 12);
        const locked = c.id && !Capes.unlocked(c.id);
        // (the sign-in event's capes: owned once signed for, not unlocked by 三连 / following)
        const how = c.ev ? this.evHow('cape:' + c.id) : [c.anim ? '动态披风' : '静态披风'];
        this.widgets.push({
          x: cx,
          y: cy,
          w: cell - 2,
          h: cell + 8,
          label: '',
          capeIcon: c.id,
          locked,
          sel: c.id === this.look.cape,
          tip: [c.name + (c.anim ? '（动态）' : ''), ...(locked ? how : [])],
          onClick: () => {
            if (locked && c.ev) this.toCheckin('cape:' + c.id);else if (locked) g.ui.open(new UnlockScreen(g, this, c.anim ? '关注 UP 主就能穿上动态披风' : '给视频三连就能穿上静态披风'));else {
              this.look.cape = c.id;
              this.layout();
            }
          }
        });
      });
    } else {
      // hats, pets, name prefixes (cosmetics.js): 'none' first, then each with its icon; all sign-in rewards for now
      const k = this.tab;
      if (k === 'pet' && !this._fishSynced && typeof Cosmetics !== 'undefined' && Cosmetics.syncBigFish) {
        this._fishSynced = true;
        Cosmetics.syncBigFish().then(r => {
          if (r && r.owned && this.game.ui.screen === this) this.layout();
        }).catch(() => {});
      }
      const C = typeof Cosmetics !== 'undefined' ? Cosmetics : null;
      const items = [{
        id: null,
        name: {
          hat: '不戴帽子',
          pet: '不带宠物',
          pre: '不用前缀'
        }[k]
      }, ...(C ? C.LIST.filter(d => d.kind === k) : [])];
      items.forEach((d, i) => {
        const cx = x0 + i % cols * cell,
          cy = y0 + Math.floor(i / cols) * (cell + 2);
        const v = d.id ? d.id.split(':')[1] : null,
          locked = !!d.id && !C.has(d.id);
        this.widgets.push({
          x: cx,
          y: cy,
          w: cell - 2,
          h: cell - 2,
          label: '',
          cosIcon: d.id,
          locked,
          sel: v === (this.look[k] || null),
          tip: [d.name, ...(locked ? this.evHow(d.id) : [])],
          onClick: () => {
            if (locked) this.toCheckin(d.id);else {
              this.look[k] = v;
              this.layout();
            }
          }
        });
      });
    }
    this.widgets.push({
      x: P.x,
      y: u.h - 28,
      w: 110,
      h: 20,
      label: () => this.busy ? '正在保存…' : this.dirty ? '保存' : '已保存',
      gold: this.dirty,
      enabled: !this.busy && this.dirty,
      onClick: () => this.saveLook()
    }, {
      x: P.x + 116,
      y: u.h - 28,
      w: 110,
      h: 20,
      label: '返回',
      onClick: () => this.back()
    });
  }
  // 选一张本地图片当皮肤（隐藏的 <input type=file>，选完立刻换成 64×64 并选中它）
  pickFile() {
    if (this.busy) return;
    let input = this.fileInput;
    if (!input) {
      input = this.fileInput = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png,image/jpeg,image/webp,image/*';
      input.style.position = 'fixed';
      input.style.left = '-9999px';
      input.style.top = '0';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.addEventListener('change', () => {
        const f = input.files && input.files[0];
        input.value = '';
        if (f) this.loadFile(f);
      });
    }
    // （手机上必须由用户手点：这里就是按钮的 onClick）
    input.click();
  }
  async loadFile(file) {
    this.busy = true;
    this.say('正在读取 ' + (file.name || '图片') + '…');
    this.layout();
    try {
      const r = await Skins.fromFile(file);
      this.look.skin = r.id;
      this.look.slim = !!r.slim;
      this.say('已换成上传的皮肤（保存后生效）');
      this.layout();
    } catch (e) {
      this.say(e.message, true);
    }
    this.busy = false;
    if (this.game.ui.screen === this) this.layout();
  }
  async useMojang() {
    const n = nameOnly(this.mojang || '');
    if (n.length < 3) {
      this.say('输入正版玩家名（3–16 个英文字母、数字或下划线）', true);
      return;
    }
    this.busy = true;
    this.say('正在查找 ' + n + ' 的皮肤…');
    this.layout();
    try {
      const cv = await Skins.load('m:' + n);
      this.look.skin = 'm:' + n;
      this.look.slim = !!cv.slim;
      this.say('找到了：' + n + (cv.slim ? '（纤细手臂）' : '（经典手臂）'));
    } catch (e) {
      this.say(e.message, true);
    }
    this.busy = false;
    this.layout();
  }
  async saveLook() {
    if (!Account.loggedIn) {
      this.game.ui.open(new LoginScreen(this.game, () => this.game.ui.open(this)));
      return;
    }
    this.busy = true;
    this.layout();
    try {
      await Account.update({
        skin: {
          ...this.look
        }
      });
      this.say('已保存');
      if (this.game.net) this.game.net.sendLook();
    } catch (e) {
      this.say(e.message, true);
    }
    this.busy = false;
    this.layout();
  }
  back() {
    Skins.setPreview(null);
    super.back();
  }
  mouseDown(ui, mx, my, b) {
    const P = this.pv();
    if (mx >= P.x && mx < P.x + P.w && my >= P.y && my < P.y + P.h) {
      this.drag = {
        x: mx,
        yaw: this.yaw
      };
      return;
    }
    super.mouseDown(ui, mx, my, b);
  }
  mouseMove(ui, mx, my) {
    if (this.drag && ui.mouse.down) this.yaw = this.drag.yaw + (mx - this.drag.x) * 0.03;else super.mouseMove(ui, mx, my);
  }
  mouseUp(ui) {
    this.drag = null;
    super.mouseUp(ui);
  }
  draw(ui) {
    // the widgets with pictures (skins' faces, capes) are drawn here; the rest as usual
    // (the tooltips last, over the pictures: FormScreen.draw puts them right after the buttons)
    const pics = this.widgets.filter(w => w.skinIcon !== undefined || w.capeIcon !== undefined || w.cosIcon !== undefined);
    const tips = this.widgets.filter(w => w.tip);
    for (const w of tips) {
      w.tip0 = w.tip;
      w.tip = null;
    }
    try {
      super.draw(ui);
    } finally {
      for (const w of tips) {
        w.tip = w.tip0;
        delete w.tip0;
      }
    }
    const c = ui.ctx;
    for (const w of pics) {
      c.strokeStyle = w.sel ? '#FFFFFF' : '#555555';
      c.lineWidth = 1;
      c.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
      if (w.skinIcon !== undefined) {
        const id = w.skinIcon ? (w.skinRaw ? String(w.skinIcon) : 'p:' + w.skinIcon) : null;
        const img = id ? this.faceOf(id) : this.game.renderer.images.steve;
        if (img) {
          c.drawImage(img, 8, 8, 8, 8, w.x + 4, w.y + 4, w.w - 8, w.h - 8);
          c.drawImage(img, 40, 8, 8, 8, w.x + 3, w.y + 3, w.w - 6, w.h - 6);
        }
      } else if (w.capeIcon) {
        Capes.drawFlat(c, w.capeIcon, w.x + 4, w.y + 3, 2, w.locked);
        if (w.locked) drawIcon(c, 'lock', w.x + w.w - 11, w.y + w.h - 11, 1, '#FFD24A');
      } else if (w.cosIcon) {
        Cosmetics.drawIcon(c, w.cosIcon, w.x + 2, w.y + 2, w.w - 4, w.locked);
        if (w.locked) drawIcon(c, 'lock', w.x + w.w - 11, w.y + w.h - 11, 1, '#FFD24A');
      } else Font.center(c, '无', w.x + w.w / 2, w.y + w.h / 2 - 4, '#A0A0A0');
    }
    for (const w of tips) if (ui.hit(w)) ui.tooltip(w.tip.map(t => ({
      text: t
    })), ui.mouse.x, ui.mouse.y);
  }
  faceOf(id) {
    const s = this.faceCache || (this.faceCache = new Map());
    if (s.has(id)) return s.get(id);
    Skins.load(id).then(cv => s.set(id, cv)).catch(() => {});
    return null;
  }
  drawExtra(ui) {
    const c = ui.ctx,
      P = this.pv(),
      g = this.game;
    drawCard(c, P.x - 2, P.y - 2, P.w + 4, P.h + 4, false);
    // the turning preview (it turns by itself unless dragged)
    if (!this.drag) this.yaw += 0.01;
    Skins.setPreview(this.look);
    const cv = g.renderer.playerPreview(g, ui, P.x, P.y, P.w, P.h, {
      yaw: this.yaw
    });
    Skins.setPreview(null);
    if (cv) {
      c.imageSmoothingEnabled = false;
      c.drawImage(cv, P.x, P.y, P.w, P.h);
    }
    // (on the prefix page: the name as others will see it)
    if (this.tab === 'pre' && typeof Cosmetics !== 'undefined') Font.center(c, fitText(Cosmetics.preChar(this.look.pre) + (Account.loggedIn && Account.name || '玩家'), P.w - 4), P.x + P.w / 2, P.y + 4, '#FFFFFF');
    Font.center(c, '拖动可以转动', P.x + P.w / 2, P.y + P.h + 4, '#808080');
    this.drawFields(ui);
    if (false) Font.center(c, fitText('登录后才能保存（换设备、联机时别人也能看到）', ui.w - 8), ui.w / 2, ui.h - 42, '#FFD24A');
  }
}