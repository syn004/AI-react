/*
 * @Author: songyanan
 * @Date: 2026-01-29 10:22:10
 * @LastEditors: songyanan
 * @LastEditTime: 2026-01-29 15:52:39
 * @Description: 查询商品信息
 */

import request from "../utils/request";

/**
 * 查询商品信息
 * @param {string} selectEpc 溯源码
 */
export function queryProductInfo(selectEpc) {
  return request({
    url: "/docking/trtjk/oneItem/oneCode/epcByBoxOrEpc",
    method: "post",
    data: {
      charset: "UTF-8",
      biz: {
        selectEpc: selectEpc,
        storeCode: 100,
        channelCode: "HSH",
      },
      developerId: "1",
      sign: "21f769d1f9753e473b329de07aa1ec3954ecde17",
      businessType: 1,
      version: "1.0",
      timestamp: 1769672624553,
    },
    baseURL: "/v1",
  });
}
