// Human 配置
export const humanConfig = {
  backend: "webgl",
  modelBasePath: "https://vladmandic.github.io/human/models/",
  face: {
    enabled: true,
    detector: { rotation: true },
    mesh: { enabled: true },
    iris: { enabled: true }, // 必须开启 iris 才能测距
    description: { enabled: true },
    emotion: { enabled: true },
    age: { enabled: true },
    gender: { enabled: true },
  },
  body: { enabled: false },
  hand: { enabled: false },
  object: { enabled: false },
};
