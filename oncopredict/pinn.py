"""PyTorch Physics-Informed Neural Network (PINN) prototype for OncoPredict.

Demonstrates how a neural surrogate couples observed multi-domain features
with mechanistic tumor growth/kill ODE residuals:
    L_total = L_data + lambda_phys * || dV_hat/dt - (r*V_hat*(1 - V_hat/K) - k_eff*C(t)*V_hat) ||^2
and provides MC-Dropout epistemic uncertainty estimates.
"""

from __future__ import annotations

from dataclasses import dataclass
import torch
import torch.nn as nn


@dataclass(frozen=True)
class PINNDemoMetrics:
    """Summary metrics from training the PyTorch PINN on a synthetic trajectory."""

    epochs: int
    initial_loss: float
    final_data_loss: float
    final_physics_loss: float
    predicted_day56_volume_cm3: float
    mc_dropout_std_cm3: float


class OncoPredictPINN(nn.Module):
    """Physics-Informed Neural Network predicting normalized tumor volume V(t)/V0."""

    def __init__(self, context_dim: int = 4, hidden_dim: int = 32, dropout_p: float = 0.12):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(1 + context_dim, hidden_dim),
            nn.Tanh(),
            nn.Dropout(p=dropout_p),
            nn.Linear(hidden_dim, hidden_dim),
            nn.Tanh(),
            nn.Dropout(p=dropout_p),
            nn.Linear(hidden_dim, 1),
            nn.Softplus(),  # Guarantees strictly positive tumor volume
        )

    def forward(self, t_norm: torch.Tensor, context: torch.Tensor) -> torch.Tensor:
        """Predict normalized tumor volume given normalized time t in [0, 1] and context."""
        x = torch.cat([t_norm, context], dim=-1)
        return self.net(x)


def compute_physics_residual(
    model: OncoPredictPINN,
    t_colloc: torch.Tensor,
    context: torch.Tensor,
    r_prolif: float,
    k_kill: float,
    v0: float,
    k_cap: float,
    horizon_days: float = 56.0,
) -> torch.Tensor:
    """Compute ODE residual dV/dt - (r*V*(1 - V/K) - k_eff*C(t)*V) using autograd."""
    t_req = t_colloc.clone().detach().requires_grad_(True)
    v_norm = model(t_req, context)
    v_pred = v_norm * v0

    dv_dtnorm = torch.autograd.grad(
        outputs=v_pred,
        inputs=t_req,
        grad_outputs=torch.ones_like(v_pred),
        create_graph=True,
    )[0]
    dv_dt = dv_dtnorm / horizon_days

    # Decaying cycle exposure proxy C(t)
    c_t = torch.exp(-1.8 * t_req) + 0.55 * torch.exp(-1.8 * torch.clamp(t_req - 0.375, min=0.0))
    physics_rhs = r_prolif * v_pred * (1.0 - v_pred / k_cap) - k_kill * c_t * v_pred
    return dv_dt - physics_rhs


def run_pinn_training_demo(
    v0: float = 24.5,
    r_prolif: float = 0.029,
    k_kill: float = 0.068,
    epochs: int = 120,
    seed: int = 7,
) -> PINNDemoMetrics:
    """Train a lightweight OncoPredictPINN on synthetic early MRI points + ODE collocation."""
    torch.manual_seed(seed)
    horizon_days = 56.0
    k_cap = max(v0 * 4.5, 45.0)

    # Synthetic context vector: [dose_intensity, egfr_norm, biomarker, 1 - resistance]
    ctx_single = torch.tensor([[1.0, 0.9, 0.85, 0.82]], dtype=torch.float32)

    # Early observed MRI points (Day 0, 7, 14)
    t_obs = torch.tensor([[0.0], [7.0 / horizon_days], [14.0 / horizon_days]], dtype=torch.float32)
    v_obs_norm = torch.tensor([[1.0], [0.98], [0.95]], dtype=torch.float32)
    ctx_obs = ctx_single.repeat(len(t_obs), 1)

    # Collocation points across [0, 56] days enforcing physics throughout horizon
    t_colloc = torch.linspace(0.0, 1.0, 17, dtype=torch.float32).unsqueeze(-1)
    ctx_colloc = ctx_single.repeat(len(t_colloc), 1)

    model = OncoPredictPINN(context_dim=4, hidden_dim=32, dropout_p=0.1)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.02)

    initial_loss = 0.0
    final_data_loss = 0.0
    final_phys_loss = 0.0

    model.train()
    for epoch in range(epochs):
        optimizer.zero_grad()
        v_pred_obs = model(t_obs, ctx_obs)
        data_loss = torch.mean((v_pred_obs - v_obs_norm) ** 2)

        residual = compute_physics_residual(
            model=model,
            t_colloc=t_colloc,
            context=ctx_colloc,
            r_prolif=r_prolif,
            k_kill=k_kill,
            v0=v0,
            k_cap=k_cap,
            horizon_days=horizon_days,
        )
        phys_loss = torch.mean(residual**2)
        loss = data_loss + 25.0 * phys_loss
        loss.backward()
        optimizer.step()

        if epoch == 0:
            initial_loss = float(loss.item())
        final_data_loss = float(data_loss.item())
        final_phys_loss = float(phys_loss.item())

    # MC-Dropout inference at Day 56 (t_norm = 1.0)
    t_end = torch.tensor([[1.0]], dtype=torch.float32)
    model.train()  # Keep dropout active for MC sampling
    with torch.no_grad():
        mc_preds = torch.stack([model(t_end, ctx_single).squeeze() * v0 for _ in range(30)])

    return PINNDemoMetrics(
        epochs=epochs,
        initial_loss=round(initial_loss, 5),
        final_data_loss=round(final_data_loss, 5),
        final_physics_loss=round(final_phys_loss, 5),
        predicted_day56_volume_cm3=round(float(mc_preds.mean().item()), 2),
        mc_dropout_std_cm3=round(float(mc_preds.std().item()), 2),
    )
