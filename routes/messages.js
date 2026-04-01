var express = require('express')
var router = express.Router()
let mongoose = require('mongoose')
let messageModel = require('../schemas/messages')
let { CheckLogin } = require('../utils/authHandler')

const MESSAGE_TYPES = ['file', 'text']

router.get('/', CheckLogin, async function (req, res, next) {
  try {
    let currentUserId = new mongoose.Types.ObjectId(req.user._id)

    let lastMessages = await messageModel.aggregate([
      {
        $match: {
          $or: [{ from: currentUserId }, { to: currentUserId }]
        }
      },
      {
        $addFields: {
          partner: {
            $cond: [{ $eq: ['$from', currentUserId] }, '$to', '$from']
          }
        }
      },
      {
        $sort: {
          createdAt: -1
        }
      },
      {
        $group: {
          _id: '$partner',
          message: { $first: '$$ROOT' }
        }
      },
      {
        $replaceRoot: {
          newRoot: '$message'
        }
      },
      {
        $sort: {
          createdAt: -1
        }
      }
    ])

    let populated = await messageModel.populate(lastMessages, [
      { path: 'from', select: 'username email fullName avatarUrl' },
      { path: 'to', select: 'username email fullName avatarUrl' }
    ])

    res.send(populated)
  } catch (error) {
    res.status(400).send({ message: error.message })
  }
})

router.get('/:userID', CheckLogin, async function (req, res, next) {
  try {
    let currentUserId = req.user._id
    let targetUserId = req.params.userID

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).send({ message: 'userID khong hop le' })
    }

    let messages = await messageModel
      .find({
        $or: [
          { from: currentUserId, to: targetUserId },
          { from: targetUserId, to: currentUserId }
        ]
      })
      .sort({ createdAt: 1 })
      .populate('from', 'username email fullName avatarUrl')
      .populate('to', 'username email fullName avatarUrl')

    res.send(messages)
  } catch (error) {
    res.status(400).send({ message: error.message })
  }
})

router.post('/', CheckLogin, async function (req, res, next) {
  try {
    let { to, messageContent } = req.body

    if (!to || !mongoose.Types.ObjectId.isValid(to)) {
      return res.status(400).send({ message: 'to khong hop le' })
    }

    if (!messageContent || typeof messageContent !== 'object') {
      return res.status(400).send({ message: 'messageContent bat buoc' })
    }

    let { type, text } = messageContent

    if (!MESSAGE_TYPES.includes(type)) {
      return res.status(400).send({ message: 'type phai la file hoac text' })
    }

    if (typeof text !== 'string' || !text.trim()) {
      return res.status(400).send({ message: 'text bat buoc va khong duoc rong' })
    }

    let newMessage = await messageModel.create({
      from: req.user._id,
      to,
      messageContent: {
        type,
        text: text.trim()
      }
    })

    let populated = await messageModel
      .findById(newMessage._id)
      .populate('from', 'username email fullName avatarUrl')
      .populate('to', 'username email fullName avatarUrl')

    res.send(populated)
  } catch (error) {
    res.status(400).send({ message: error.message })
  }
})

module.exports = router
