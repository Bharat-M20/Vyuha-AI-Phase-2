from pathlib import Path

import joblib
import requests


SAVE_DIR = (
    Path(__file__)
    .resolve()
    .parents[2]
    / "saved_models"
)


def main():

    X_test = joblib.load(
        SAVE_DIR / "X_test.joblib"
    )

    y_test = joblib.load(
        SAVE_DIR / "y_test.joblib"
    )

    encoder = joblib.load(
        SAVE_DIR / "label_encoder.joblib"
    )

    sample = X_test.iloc[0]

    actual_label = encoder.inverse_transform(
        [y_test[0]]
    )[0]

    response = requests.post(
        "http://127.0.0.1:8000/predict",
        json={
            "features":
            sample.astype(float).tolist()
        },
        timeout=10,
    )

    response.raise_for_status()

    prediction = response.json()

    print(
        "\n========== VYUHA AI TEST ==========\n"
    )

    print(
        f"Actual Traffic     : {actual_label}"
    )

    print(
        f"AI Prediction      : {prediction['rawLabel']}"
    )

    print(
        f"Confidence         : {prediction['confidencePercent']}%"
    )

    print(
        f"Anomaly Detected   : {prediction['anomaly']}"
    )

    print(
        f"Risk Score         : {prediction['riskScore']}"
    )

    print(
        "\n===================================\n"
    )


if __name__ == "__main__":
    main()
